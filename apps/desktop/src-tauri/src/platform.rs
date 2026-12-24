use std::path::{Path, PathBuf};

#[cfg(any(target_os = "windows", test))]
fn windows_lockfile(executable: &Path) -> Option<PathBuf> {
    (executable
        .file_name()?
        .to_str()?
        .eq_ignore_ascii_case("LeagueClient.exe"))
    .then(|| executable.with_file_name("lockfile"))
}

#[cfg(any(target_os = "macos", test))]
fn macos_lockfile(executable: &Path) -> Option<PathBuf> {
    let macos = executable.parent()?;
    if executable.file_name()? != "LeagueClient" || macos.file_name()? != "MacOS" {
        return None;
    }
    let contents = macos.parent()?;
    (contents.file_name()? == "Contents").then(|| contents.join("LoL/lockfile"))
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) async fn lockfile() -> Option<(u32, PathBuf)> {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};

    tokio::task::spawn_blocking(|| {
        let mut system = System::new();
        system.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
        );
        let mut candidates = system.processes().values().filter_map(|process| {
            let executable = process.exe()?;
            #[cfg(target_os = "windows")]
            let path = windows_lockfile(executable)?;
            #[cfg(target_os = "macos")]
            let path = macos_lockfile(executable)?;
            Some((process.pid().as_u32(), path))
        });
        let candidate = candidates.next()?;
        candidates.next().is_none().then_some(candidate)
    })
    .await
    .ok()
    .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locates_lockfile_relative_to_each_supported_client() {
        assert_eq!(
            windows_lockfile(Path::new("League of Legends/LeagueClient.exe")),
            Some(PathBuf::from("League of Legends/lockfile"))
        );
        assert_eq!(
            macos_lockfile(Path::new(
                "League of Legends.app/Contents/MacOS/LeagueClient"
            )),
            Some(PathBuf::from("League of Legends.app/Contents/LoL/lockfile"))
        );
        assert_eq!(windows_lockfile(Path::new("LeagueClientUx.exe")), None);
        assert_eq!(macos_lockfile(Path::new("MacOS/LeagueClient")), None);
    }
}
