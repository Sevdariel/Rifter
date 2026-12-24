#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(any(target_os = "windows", target_os = "macos"))]
fn main() -> tauri::Result<()> {
    rifter_desktop::run()
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
fn main() -> std::process::ExitCode {
    eprintln!("Rifter Desktop supports Windows and macOS.");
    std::process::ExitCode::FAILURE
}
