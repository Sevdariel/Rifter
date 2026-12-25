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

impl ApiUploadTransport {
    #[cfg(any(target_os = "windows", target_os = "macos"))]
    pub(crate) fn from_env() -> Option<Self> {
        let base = std::env::var("RIFTER_API_BASE_URL").ok()?;
        let token = std::env::var("RIFTER_API_TOKEN").ok()?;
        Self::new(&base, token)
    }

    pub(crate) fn new(base_url: &str, token: String) -> Option<Self> {
        let mut base_url = reqwest::Url::parse(base_url).ok()?;
        if !base_url.username().is_empty()
            || base_url.password().is_some()
            || base_url.query().is_some()
            || base_url.fragment().is_some()
        {
            return None;
        }
        let loopback = matches!(
            base_url.host_str(),
            Some("localhost" | "127.0.0.1" | "::1" | "[::1]")
        );
        if base_url.scheme() != "https" && !(loopback && base_url.scheme() == "http") {
            return None;
        }
        if token.len() < 16 || !token.bytes().all(|byte| byte.is_ascii_graphic()) {
            return None;
        }
        if !base_url.path().ends_with('/') {
            let path = format!("{}/", base_url.path());
            base_url.set_path(&path);
        }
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
