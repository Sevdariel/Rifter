fn main() -> Result<(), Box<dyn std::error::Error>> {
    let target_os = std::env::var("CARGO_CFG_TARGET_OS")?;
    if matches!(target_os.as_str(), "windows" | "macos") {
        tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&[
                "health_check",
                "app_info",
                "get_capture_status",
                "get_lcu_status",
                "get_desktop_settings",
                "set_recording_enabled",
                "set_sync_enabled",
                "configure_upload",
                "clear_upload",
                "check_desktop_update",
                "install_desktop_update",
            ]),
        ))?;
    }

    Ok(())
}
