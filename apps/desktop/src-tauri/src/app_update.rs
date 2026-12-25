use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum AppUpdateError {
    NotConfigured,
    CheckFailed,
    NoPendingUpdate,
    InstallFailed,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct DesktopUpdateMetadata {
    pub(crate) version: String,
    pub(crate) current_version: String,
    pub(crate) notes: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "event", content = "data")]
pub(crate) enum DownloadEvent {
    #[serde(rename_all = "camelCase")]
    Started {
        content_length: Option<u64>,
    },
    #[serde(rename_all = "camelCase")]
    Progress {
        chunk_length: usize,
    },
    Finished,
}

pub(crate) fn configured_pubkey(value: Option<&str>) -> Option<&str> {
    value.map(str::trim).filter(|value| !value.is_empty())
}

pub(crate) fn compile_time_pubkey() -> Option<&'static str> {
    configured_pubkey(Some(include_str!("../updater.pub")))
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
const MAX_UPDATE_ARTIFACT_BYTES: u64 = 256 * 1024 * 1024;

fn bounded_notes(notes: Option<String>) -> Option<String> {
    const MAX_NOTES_CHARS: usize = 4096;
    notes.map(|notes| notes.chars().take(MAX_NOTES_CHARS).collect())
}

fn authorized_installer_bytes(bytes: &[u8], artifact_kind: &str) -> bool {
    match artifact_kind {
        "nsis" => bytes.starts_with(b"MZ"),
        "msi" => bytes.starts_with(&[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]),
        "app" => bytes.starts_with(&[0x1F, 0x8B, 0x08]),
        _ => false,
    }
}

fn authorized_release_download_url(
    scheme: &str,
    host: Option<&str>,
    path: &str,
    version: &str,
    artifact_kind: &str,
) -> bool {
    let expected_file_name = match artifact_kind {
        "nsis" => format!("Rifter_{version}_x64-setup.exe"),
        "msi" => format!("Rifter_{version}_x64_en-US.msi"),
        "app" => "Rifter.app.tar.gz".to_owned(),
        _ => return false,
    };
    scheme == "https"
        && host == Some("github.com")
        && path
            == format!(
                "/Sevdariel/Rifter/releases/download/desktop-v{version}/{expected_file_name}"
            )
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) mod native {
    use super::{
        AppUpdateError, DesktopUpdateMetadata, DownloadEvent, MAX_UPDATE_ARTIFACT_BYTES,
        authorized_installer_bytes, authorized_release_download_url, bounded_notes,
        compile_time_pubkey,
    };
    use std::sync::{
        Arc, Mutex, MutexGuard,
        atomic::{AtomicBool, Ordering},
    };
    use std::time::Duration;
    use tauri::{
        AppHandle, State,
        ipc::Channel,
        utils::{config::BundleType, platform::bundle_type},
    };
    use tauri_plugin_updater::{Update, UpdaterExt};
    use tokio::sync::Notify;

    pub(crate) struct PendingUpdate(Mutex<Option<Update>>);

    impl PendingUpdate {
        pub(crate) fn new() -> Self {
            Self(Mutex::new(None))
        }
    }

    fn pending_lock(state: &PendingUpdate) -> MutexGuard<'_, Option<Update>> {
        state
            .0
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
    }

    fn current_artifact_kind() -> Option<&'static str> {
        match bundle_type() {
            Some(BundleType::Nsis) => Some("nsis"),
            Some(BundleType::Msi) => Some("msi"),
            Some(BundleType::App) => Some("app"),
            _ => None,
        }
    }

    #[tauri::command]
    pub async fn check_desktop_update(
        app: AppHandle,
        pending_update: State<'_, PendingUpdate>,
    ) -> Result<Option<DesktopUpdateMetadata>, AppUpdateError> {
        let pubkey = compile_time_pubkey().ok_or(AppUpdateError::NotConfigured)?;
        *pending_lock(&pending_update) = None;

        let artifact_kind = current_artifact_kind().ok_or(AppUpdateError::CheckFailed)?;
        let mut update = app
            .updater_builder()
            .pubkey(pubkey)
            .timeout(Duration::from_secs(15))
            .build()
            .map_err(|_| AppUpdateError::CheckFailed)?
            .check()
            .await
            .map_err(|_| AppUpdateError::CheckFailed)?;
        if let Some(update) = update.as_mut() {
            update.timeout = Some(Duration::from_secs(15));
        }
        if let Some(update) = update.as_ref() {
            let url = &update.download_url;
            if !authorized_release_download_url(
                url.scheme(),
                url.host_str(),
                url.path(),
                &update.version,
                artifact_kind,
            ) {
                return Err(AppUpdateError::CheckFailed);
            }
        }
        let metadata = update.as_ref().map(|update| DesktopUpdateMetadata {
            version: update.version.clone(),
            current_version: update.current_version.clone(),
            notes: bounded_notes(update.body.clone()),
        });
        *pending_lock(&pending_update) = update;
        Ok(metadata)
    }

    #[tauri::command]
    pub async fn install_desktop_update(
        pending_update: State<'_, PendingUpdate>,
        on_event: Channel<DownloadEvent>,
    ) -> Result<(), AppUpdateError> {
        let update = pending_lock(&pending_update)
            .take()
            .ok_or(AppUpdateError::NoPendingUpdate)?;
        let mut started = false;
        let chunk_events = on_event.clone();
        let finish_events = on_event.clone();

        let limit_exceeded = Arc::new(AtomicBool::new(false));
        let limit_notify = Arc::new(Notify::new());
        let callback_limit_exceeded = Arc::clone(&limit_exceeded);
        let callback_limit_notify = Arc::clone(&limit_notify);
        let mut downloaded_bytes = 0u64;
        let download = update.download(
            move |chunk_length, content_length| {
                if !started {
                    let _ = chunk_events.send(DownloadEvent::Started { content_length });
                    started = true;
                }
                downloaded_bytes = downloaded_bytes.saturating_add(chunk_length as u64);
                if content_length.is_some_and(|length| length > MAX_UPDATE_ARTIFACT_BYTES)
                    || downloaded_bytes > MAX_UPDATE_ARTIFACT_BYTES
                {
                    callback_limit_exceeded.store(true, Ordering::Relaxed);
                    callback_limit_notify.notify_one();
                }
                let _ = chunk_events.send(DownloadEvent::Progress { chunk_length });
            },
            move || {
                let _ = finish_events.send(DownloadEvent::Finished);
            },
        );
        tokio::pin!(download);
        let bytes = loop {
            if limit_exceeded.load(Ordering::Relaxed) {
                return Err(AppUpdateError::InstallFailed);
            }
            tokio::select! {
                result = &mut download => {
                    break result.map_err(|_| AppUpdateError::InstallFailed)?;
                },
                _ = limit_notify.notified() => {}
            }
        };
        let artifact_kind = current_artifact_kind().ok_or(AppUpdateError::InstallFailed)?;
        if !authorized_installer_bytes(&bytes, artifact_kind) {
            return Err(AppUpdateError::InstallFailed);
        }
        update
            .install(bytes)
            .map_err(|_| AppUpdateError::InstallFailed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn updater_pubkey_requires_a_nonempty_value() {
        assert_eq!(configured_pubkey(Some("public-key")), Some("public-key"));
        assert_eq!(
            configured_pubkey(Some("  public-key  ")),
            Some("public-key")
        );
        assert_eq!(configured_pubkey(Some("")), None);
        assert_eq!(configured_pubkey(Some("   ")), None);
        assert_eq!(configured_pubkey(None), None);
    }

    #[test]
    fn update_errors_are_stable_machine_codes() {
        for (error, expected) in [
            (AppUpdateError::NotConfigured, "notConfigured"),
            (AppUpdateError::CheckFailed, "checkFailed"),
            (AppUpdateError::NoPendingUpdate, "noPendingUpdate"),
            (AppUpdateError::InstallFailed, "installFailed"),
        ] {
            assert_eq!(
                serde_json::to_value(error).unwrap(),
                serde_json::json!(expected)
            );
        }
    }

    #[test]
    fn update_metadata_and_compile_time_key_have_stable_shapes() {
        let metadata = DesktopUpdateMetadata {
            version: "1.2.3".into(),
            current_version: "1.2.2".into(),
            notes: Some("Bug fixes".into()),
        };
        assert_eq!(
            serde_json::to_value(metadata).unwrap(),
            serde_json::json!({
                "version": "1.2.3",
                "currentVersion": "1.2.2",
                "notes": "Bug fixes",
            })
        );
        assert_eq!(
            compile_time_pubkey(),
            configured_pubkey(Some(include_str!("../updater.pub")))
        );
    }

    #[test]
    fn update_notes_are_bounded_before_reaching_the_webview() {
        let long = "a".repeat(5000);
        assert_eq!(
            bounded_notes(Some(long)).map(|notes| notes.len()),
            Some(4096)
        );
        assert_eq!(bounded_notes(None), None);
    }

    #[test]
    fn update_downloads_are_restricted_to_the_signed_github_release_tag() {
        let path = "/Sevdariel/Rifter/releases/download/desktop-v1.2.3/Rifter_1.2.3_x64-setup.exe";
        assert!(authorized_release_download_url(
            "https",
            Some("github.com"),
            path,
            "1.2.3",
            "nsis"
        ));
        assert!(!authorized_release_download_url(
            "http",
            Some("github.com"),
            path,
            "1.2.3",
            "nsis"
        ));
        assert!(!authorized_release_download_url(
            "https",
            Some("evil.example"),
            path,
            "1.2.3",
            "nsis"
        ));
        assert!(!authorized_release_download_url(
            "https",
            Some("github.com"),
            "/other/repo/asset",
            "1.2.3",
            "nsis"
        ));
        assert!(!authorized_release_download_url(
            "https",
            Some("github.com"),
            path,
            "1.2.4",
            "nsis"
        ));
        assert!(!authorized_release_download_url(
            "https",
            Some("github.com"),
            path,
            "1.2.3",
            "msi"
        ));
        assert!(!authorized_release_download_url(
            "https",
            Some("github.com"),
            "/Sevdariel/Rifter/releases/download/desktop-v1.2.3/renamed.exe",
            "1.2.3",
            "nsis"
        ));
        assert!(!authorized_release_download_url(
            "https",
            Some("github.com"),
            "/Sevdariel/Rifter/releases/download/desktop-v1.2.3/Rifter.app.tar.gz",
            "1.2.3",
            "nsis"
        ));
        assert!(authorized_release_download_url(
            "https",
            Some("github.com"),
            "/Sevdariel/Rifter/releases/download/desktop-v1.2.3/Rifter.app.tar.gz",
            "1.2.3",
            "app"
        ));
    }

    #[test]
    fn installer_bytes_must_match_the_running_bundle_family() {
        assert!(authorized_installer_bytes(b"MZ\0\0", "nsis"));
        assert!(authorized_installer_bytes(
            &[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1],
            "msi"
        ));
        assert!(authorized_installer_bytes(&[0x1F, 0x8B, 0x08, 0], "app"));
        assert!(!authorized_installer_bytes(b"MZ\0\0", "msi"));
        assert!(!authorized_installer_bytes(
            &[0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1],
            "nsis"
        ));
        assert!(!authorized_installer_bytes(b"MZ\0\0", "app"));
        assert!(!authorized_installer_bytes(b"MZ\0\0", "unknown"));
    }

    #[test]
    fn download_events_keep_a_stable_ipc_contract() {
        assert_eq!(
            serde_json::to_value(DownloadEvent::Started {
                content_length: Some(42),
            })
            .unwrap(),
            serde_json::json!({
                "event": "Started",
                "data": { "contentLength": 42 },
            })
        );
        assert_eq!(
            serde_json::to_value(DownloadEvent::Progress { chunk_length: 7 }).unwrap(),
            serde_json::json!({
                "event": "Progress",
                "data": { "chunkLength": 7 },
            })
        );
        assert_eq!(
            serde_json::to_value(DownloadEvent::Finished).unwrap(),
            serde_json::json!({ "event": "Finished" })
        );
    }
}
