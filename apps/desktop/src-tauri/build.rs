fn main() -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(any(target_os = "windows", target_os = "macos"))]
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
        ]),
    ))?;

    Ok(())
}
