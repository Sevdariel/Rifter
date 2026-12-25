use crate::upload_queue::{ReplayFiles, UploadFailure, UploadTransport};
use serde::Deserialize;
use std::path::Path;
use std::time::Duration;

const ROFL_LIMIT: u64 = 100_000_000;
const JSON_LIMIT: u64 = 8_000_000;
const BODY_LIMIT: usize = 64 * 1024;
const API_TIMEOUT: Duration = Duration::from_secs(120);

/// HTTP transport for the persistent upload queue. Credentials stay in memory;
/// the queue journal contains only game IDs and local paths.
pub(crate) struct ApiUploadTransport {
    client: reqwest::Client,
    base_url: reqwest::Url,
    token: String,
}

#[derive(Deserialize)]
struct SyncOneResponse {
    skipped: Option<String>,
}

fn valid_token(token: &str) -> bool {
    token.len() >= 16 && token.bytes().all(|byte| byte.is_ascii_graphic())
}

fn validated_base_url(base_url: &str) -> Option<reqwest::Url> {
    let mut url = reqwest::Url::parse(base_url).ok()?;
    if !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return None;
    }
    let loopback = matches!(
        url.host_str(),
        Some("localhost" | "127.0.0.1" | "::1" | "[::1]")
    );
    if url.scheme() != "https" && !(loopback && url.scheme() == "http") {
        return None;
    }
    if !url.path().ends_with('/') {
        let path = format!("{}/", url.path());
        url.set_path(&path);
    }
    Some(url)
}

impl ApiUploadTransport {
    pub(crate) fn config_valid(base_url: &str, token: &str) -> bool {
        validated_base_url(base_url).is_some() && valid_token(token)
    }

    pub(crate) fn new(base_url: &str, token: String) -> Option<Self> {
        if !valid_token(&token) {
            return None;
        }
        let base_url = validated_base_url(base_url)?;
        let client = reqwest::Client::builder()
            .redirect(reqwest::redirect::Policy::none())
            .timeout(API_TIMEOUT)
            .build()
            .ok()?;
        Some(Self {
            client,
            base_url,
            token,
        })
    }

    fn endpoint(&self, path: &str) -> Option<reqwest::Url> {
        self.base_url.join(path).ok()
    }

    fn request(&self, method: reqwest::Method, path: &str) -> Option<reqwest::RequestBuilder> {
        let url = self.endpoint(path)?;
        Some(
            self.client
                .request(method, url)
                .header("x-rifter-token", &self.token),
        )
    }

    async fn sync_match(&self, game_id: &str) -> Result<(), UploadFailure> {
        let Some(request) = self.request(reqwest::Method::POST, "matches/sync/one") else {
            return Err(UploadFailure::Permanent);
        };
        let response = request
            .json(&serde_json::json!({ "matchId": game_id }))
            .send()
            .await
            .map_err(|_| UploadFailure::Retryable)?;
        if !response.status().is_success() {
            return Err(failure_for_status(response.status().as_u16()));
        }
        let body = bounded_body(response).await?;
        let result: SyncOneResponse =
            serde_json::from_slice(&body).map_err(|_| UploadFailure::Retryable)?;
        match result.skipped.as_deref() {
            Some("NOT_OWNED" | "NON_SR_QUEUE") => Err(UploadFailure::Permanent),
            _ => Ok(()),
        }
    }

    async fn upload_file(
        &self,
        game_id: &str,
        kind: &str,
        path: &Path,
        limit: u64,
    ) -> Result<(), UploadFailure> {
        let metadata = tokio::fs::metadata(path)
            .await
            .map_err(|_| UploadFailure::Retryable)?;
        if !metadata.is_file() || metadata.len() == 0 || metadata.len() > limit {
            return Err(UploadFailure::Permanent);
        }
        let bytes = tokio::fs::read(path)
            .await
            .map_err(|_| UploadFailure::Retryable)?;
        let Some(request) =
            self.request(reqwest::Method::PUT, &format!("replays/{game_id}/{kind}"))
        else {
            return Err(UploadFailure::Permanent);
        };
        let response = request
            .header(reqwest::header::CONTENT_TYPE, "application/octet-stream")
            .body(bytes)
            .send()
            .await
            .map_err(|_| UploadFailure::Retryable)?;
        if response.status() == reqwest::StatusCode::NO_CONTENT {
            Ok(())
        } else {
            Err(failure_for_status(response.status().as_u16()))
        }
    }
}

impl UploadTransport for ApiUploadTransport {
    async fn upload(&self, game_id: &str, files: &ReplayFiles) -> Result<(), UploadFailure> {
        self.sync_match(game_id).await?;
        self.upload_file(game_id, "rofl", &files.rofl, ROFL_LIMIT)
            .await?;
        self.upload_file(game_id, "json", &files.json, JSON_LIMIT)
            .await
    }
}

pub(crate) fn failure_for_status(status: u16) -> UploadFailure {
    match status {
        408 | 425 | 429 | 500..=599 => UploadFailure::Retryable,
        _ => UploadFailure::Permanent,
    }
}

async fn bounded_body(mut response: reqwest::Response) -> Result<Vec<u8>, UploadFailure> {
    let mut body = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|_| UploadFailure::Retryable)?
    {
        if body.len() + chunk.len() > BODY_LIMIT {
            return Err(UploadFailure::Retryable);
        }
        body.extend_from_slice(&chunk);
    }
    Ok(body)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_transient_and_permanent_http_failures() {
        for status in [408, 429, 500, 503] {
            assert_eq!(failure_for_status(status), UploadFailure::Retryable);
        }
        for status in [400, 401, 403, 404, 413, 415] {
            assert_eq!(failure_for_status(status), UploadFailure::Permanent);
        }
    }

    #[test]
    fn validates_public_https_and_loopback_configuration() {
        assert!(
            ApiUploadTransport::new("https://api.example.com", "1234567890123456".into()).is_some()
        );
        assert!(
            ApiUploadTransport::new("http://localhost:3000", "1234567890123456".into()).is_some()
        );
        assert!(
            ApiUploadTransport::new("http://api.example.com", "1234567890123456".into()).is_none()
        );
        assert!(
            ApiUploadTransport::new("https://user:secret@example.com", "1234567890123456".into())
                .is_none()
        );
        assert!(ApiUploadTransport::new("https://api.example.com", "short".into()).is_none());
    }
}
