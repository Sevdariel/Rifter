use crate::api_upload::ApiUploadTransport;
use crate::keychain;
use crate::settings::{DesktopSettings, DesktopSettingsView, parse_settings};
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tokio::sync::watch;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum SettingsError {
    InvalidInput,
    StorageUnavailable,
    PersistenceFailed,
}

pub(crate) struct SettingsStore {
    path: PathBuf,
    settings: Mutex<DesktopSettings>,
    sender: watch::Sender<DesktopSettings>,
}

impl SettingsStore {
    pub(crate) fn open(path: PathBuf) -> Arc<Self> {
        let settings = fs::read(&path)
            .ok()
            .and_then(|bytes| parse_settings(&bytes))
            .unwrap_or_default();
        let (sender, _) = watch::channel(settings.clone());
        Arc::new(Self {
            path,
            settings: Mutex::new(settings),
            sender,
        })
    }

    pub(crate) fn subscribe(&self) -> watch::Receiver<DesktopSettings> {
        self.sender.subscribe()
    }

    pub(crate) fn view(&self) -> DesktopSettingsView {
        self.snapshot().view()
    }

    pub(crate) async fn set_recording_enabled(&self, enabled: bool) -> Result<(), SettingsError> {
        let mut next = self.snapshot();
        next.recording_enabled = enabled;
        self.persist_and_publish(next).await
    }

    pub(crate) async fn set_sync_enabled(&self, enabled: bool) -> Result<(), SettingsError> {
        let mut next = self.snapshot();
        next.sync_enabled = enabled && next.upload_configured;
        self.persist_and_publish(next).await
    }

    pub(crate) async fn configure_upload(
        &self,
        base_url: String,
        token: String,
    ) -> Result<(), SettingsError> {
        if !ApiUploadTransport::config_valid(&base_url, &token) {
            return Err(SettingsError::InvalidInput);
        }
        let previous_token = tokio::task::spawn_blocking(keychain::read_token)
            .await
            .map_err(|_| SettingsError::StorageUnavailable)?
            .map_err(|_| SettingsError::StorageUnavailable)?;
        let stored = tokio::task::spawn_blocking(move || keychain::store_token(&token))
            .await
            .map_err(|_| SettingsError::StorageUnavailable)?;
        stored.map_err(|_| SettingsError::StorageUnavailable)?;

        let mut next = self.snapshot();
        next.api_base_url = Some(base_url);
        next.upload_configured = true;
        next.sync_enabled = true;
        if let Err(error) = self.persist_and_publish(next).await {
            let _ = tokio::task::spawn_blocking(move || match previous_token {
                Some(previous) => keychain::store_token(&previous),
                None => keychain::delete_token(),
            })
            .await;
            return Err(error);
        }
        Ok(())
    }

    pub(crate) async fn clear_upload(&self) -> Result<(), SettingsError> {
        tokio::task::spawn_blocking(keychain::delete_token)
            .await
            .map_err(|_| SettingsError::StorageUnavailable)?
            .map_err(|_| SettingsError::StorageUnavailable)?;
        let mut next = self.snapshot();
        next.api_base_url = None;
        next.upload_configured = false;
        next.sync_enabled = false;
        self.persist_and_publish(next).await
    }

    fn snapshot(&self) -> DesktopSettings {
        match self.settings.lock() {
            Ok(settings) => settings.clone(),
            Err(poisoned) => poisoned.into_inner().clone(),
        }
    }

    async fn persist_and_publish(&self, next: DesktopSettings) -> Result<(), SettingsError> {
        let path = self.path.clone();
        let serialized = next.clone();
        tokio::task::spawn_blocking(move || persist_settings(&path, &serialized))
            .await
            .map_err(|_| SettingsError::PersistenceFailed)?
            .map_err(|_| SettingsError::PersistenceFailed)?;
        match self.settings.lock() {
            Ok(mut settings) => *settings = next.clone(),
            Err(poisoned) => *poisoned.into_inner() = next.clone(),
        }
        self.sender.send_replace(next);
        Ok(())
    }
}

fn persist_settings(path: &Path, settings: &DesktopSettings) -> Result<(), ()> {
    let parent = path.parent().ok_or(())?;
    fs::create_dir_all(parent).map_err(|_| ())?;
    let bytes = serde_json::to_vec_pretty(settings).map_err(|_| ())?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent).map_err(|_| ())?;
    temporary.write_all(&bytes).map_err(|_| ())?;
    temporary.persist(path).map_err(|_| ())?;
    Ok(())
}
