use serde::Serialize;

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct HealthStatus {
    status: &'static str,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct AppInfo {
    name: &'static str,
    version: &'static str,
}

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

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub fn run() -> tauri::Result<()> {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![health_check, app_info])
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
