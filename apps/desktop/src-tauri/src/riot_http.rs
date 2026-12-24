#[cfg(any(target_os = "windows", target_os = "macos"))]
use serde::de::DeserializeOwned;
#[cfg(any(target_os = "windows", target_os = "macos"))]
use std::time::Duration;

#[cfg(any(target_os = "windows", target_os = "macos"))]
const RIOT_ROOT: &[u8] = include_bytes!("riot-root.cer");
#[cfg(any(target_os = "windows", target_os = "macos"))]
const MAX_RESPONSE: usize = 2 * 1024 * 1024;
#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) const TIMEOUT: Duration = Duration::from_secs(3);

#[derive(Debug, PartialEq, Eq)]
pub(crate) enum LocalError {
    Unavailable,
    Invalid,
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) fn tls() -> Result<native_tls::TlsConnector, LocalError> {
    let root = native_tls::Certificate::from_pem(RIOT_ROOT).map_err(|_| LocalError::Invalid)?;
    native_tls::TlsConnector::builder()
        .disable_built_in_roots(true)
        .add_root_certificate(root)
        .danger_accept_invalid_hostnames(true)
        .build()
        .map_err(|_| LocalError::Unavailable)
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) fn client() -> Result<reqwest::Client, LocalError> {
    // Tungstenite's TRACE handshake log includes the Authorization header.
    const { assert!(matches!(log::STATIC_MAX_LEVEL, log::LevelFilter::Debug)) };
    reqwest::Client::builder()
        .tls_backend_preconfigured(tls()?)
        .https_only(true)
        .no_proxy()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(TIMEOUT)
        .build()
        .map_err(|_| LocalError::Unavailable)
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) async fn send(
    request: reqwest::RequestBuilder,
) -> Result<reqwest::Response, LocalError> {
    let response = request.send().await.map_err(|_| LocalError::Unavailable)?;
    if !response.status().is_success() {
        return Err(LocalError::Unavailable);
    }
    Ok(response)
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) async fn json<T: DeserializeOwned>(
    request: reqwest::RequestBuilder,
) -> Result<T, LocalError> {
    let mut response = send(request).await?;
    let mut body = Vec::new();
    while let Some(bytes) = response
        .chunk()
        .await
        .map_err(|_| LocalError::Unavailable)?
    {
        if body.len() + bytes.len() > MAX_RESPONSE {
            return Err(LocalError::Invalid);
        }
        body.extend_from_slice(&bytes);
    }
    serde_json::from_slice(&body).map_err(|_| LocalError::Invalid)
}
