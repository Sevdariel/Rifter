use serde::{Deserialize, Serialize};

fn recording_default() -> bool {
    true
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq)]
pub(crate) struct DesktopSettings {
    #[serde(default = "recording_default")]
    pub(crate) recording_enabled: bool,
    #[serde(default)]
    pub(crate) sync_enabled: bool,
    #[serde(default)]
    pub(crate) api_base_url: Option<String>,
    #[serde(default)]
    pub(crate) upload_configured: bool,
}

impl Default for DesktopSettings {
    fn default() -> Self {
        Self {
            recording_enabled: true,
            sync_enabled: false,
            api_base_url: None,
            upload_configured: false,
        }
    }
}

impl DesktopSettings {
    pub(crate) fn normalized(mut self) -> Self {
        if self.api_base_url.as_deref().is_none_or(str::is_empty) {
            self.api_base_url = None;
            self.upload_configured = false;
        }
        if !self.upload_configured {
            self.sync_enabled = false;
        }
        self
    }

    #[cfg(any(target_os = "windows", target_os = "macos"))]
    pub(crate) fn view(&self) -> DesktopSettingsView {
        DesktopSettingsView {
            recording_enabled: self.recording_enabled,
            sync_enabled: self.sync_enabled,
            api_base_url: self.api_base_url.clone(),
            upload_configured: self.upload_configured,
        }
    }
}

#[derive(Clone, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) struct DesktopSettingsView {
    pub(crate) recording_enabled: bool,
    pub(crate) sync_enabled: bool,
    pub(crate) api_base_url: Option<String>,
    pub(crate) upload_configured: bool,
}

pub(crate) fn parse_settings(bytes: &[u8]) -> Option<DesktopSettings> {
    serde_json::from_slice::<DesktopSettings>(bytes)
        .ok()
        .map(DesktopSettings::normalized)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_to_local_recording_without_sync() {
        let settings = parse_settings(br"{}").unwrap();
        assert!(settings.recording_enabled);
        assert!(!settings.sync_enabled);
        assert!(!settings.upload_configured);
    }

    #[test]
    fn normalizes_incomplete_or_inconsistent_upload_configuration() {
        let incomplete =
            parse_settings(br#"{"sync_enabled":true,"upload_configured":true}"#).unwrap();
        assert!(!incomplete.sync_enabled);
        assert!(!incomplete.upload_configured);

        let not_configured =
            parse_settings(br#"{"sync_enabled":true,"api_base_url":"https://api.example.com"}"#)
                .unwrap();
        assert!(!not_configured.sync_enabled);
    }

    #[test]
    fn rejects_wrong_types_instead_of_overwriting_user_choices() {
        assert!(parse_settings(br#"{"recording_enabled":"yes"}"#).is_none());
        assert!(parse_settings(b"not json").is_none());
    }
}
