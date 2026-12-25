use serde::Serialize;

pub mod upload_queue;

#[cfg(any(target_os = "windows", target_os = "macos"))]
mod api_upload;

#[cfg(any(test, target_os = "windows", target_os = "macos"))]
mod capture_runtime;
#[cfg(any(test, target_os = "windows", target_os = "macos"))]
mod lcu;
#[cfg(any(test, target_os = "windows", target_os = "macos"))]
mod live_capture;
#[cfg(any(test, target_os = "windows", target_os = "macos"))]
mod platform;
#[cfg(any(test, target_os = "windows", target_os = "macos"))]
mod replay_playback;
#[cfg(any(test, target_os = "windows", target_os = "macos"))]
mod replay_watcher;
#[cfg(any(test, target_os = "windows", target_os = "macos"))]
mod riot_http;

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct HealthStatus {
    status: &'static str,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct AppInfo {
    name: &'static str,
    version: &'static str,
}

pub use commands::{app_info, health_check};

mod commands {
    use super::{AppInfo, HealthStatus};

    #[cfg_attr(any(target_os = "windows", target_os = "macos"), tauri::command)]
    pub fn health_check() -> HealthStatus {
        HealthStatus { status: "ok" }
    }

    #[cfg_attr(any(target_os = "windows", target_os = "macos"), tauri::command)]
    pub fn app_info() -> AppInfo {
        AppInfo {
            name: "Rifter",
            version: env!("CARGO_PKG_VERSION"),
        }
    }
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
mod native_status {
    use crate::capture_runtime::{CaptureStatus, LcuStatus, native::Runtime};

    #[tauri::command]
    pub fn get_capture_status(runtime: tauri::State<'_, Runtime>) -> CaptureStatus {
        runtime.status.borrow().0
    }

    #[tauri::command]
    pub fn get_lcu_status(runtime: tauri::State<'_, Runtime>) -> LcuStatus {
        runtime.status.borrow().1
    }
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
mod replay_commands {
    use crate::replay_playback::{PlaybackError, seek, validate};

    #[tauri::command]
    pub async fn seek_replay(time: f64, paused: bool, speed: f64) -> Result<(), PlaybackError> {
        seek(validate(time, paused, speed)?).await
    }
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub fn run() -> tauri::Result<()> {
    use tauri::Manager;

    tauri::Builder::default()
        .setup(|app| {
            let folder = app.path().app_local_data_dir()?.join("captures");
            app.manage(capture_runtime::native::start(folder));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::health_check,
            commands::app_info,
            native_status::get_capture_status,
            native_status::get_lcu_status,
            replay_commands::seek_replay
        ])
        .run(tauri::generate_context!())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn health_check_reports_ready() {
        assert_eq!(health_check(), HealthStatus { status: "ok" });
    }

    #[test]
    fn app_info_exposes_the_product_and_crate_version() {
        assert_eq!(
            app_info(),
            AppInfo {
                name: "Rifter",
                version: env!("CARGO_PKG_VERSION"),
            },
        );
    }
}
