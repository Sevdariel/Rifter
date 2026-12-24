use std::path::{Path, PathBuf};
use std::time::SystemTime;

pub(crate) struct ReplayWatcher {
    folder: PathBuf,
    suffix: String,
    previous: Option<(PathBuf, u64, SystemTime)>,
}

impl ReplayWatcher {
    pub(crate) fn new(folder: PathBuf, game_id: u64) -> Self {
        Self {
            folder,
            suffix: format!("-{game_id}"),
            previous: None,
        }
    }

    pub(crate) async fn scan(&mut self) -> std::io::Result<Option<PathBuf>> {
        let current = self.candidate().await?;
        let ready = if current.is_some() && current == self.previous {
            current.as_ref().map(|(path, _, _)| path.clone())
        } else {
            None
        };
        self.previous = current;
        Ok(ready)
    }

    async fn candidate(&self) -> std::io::Result<Option<(PathBuf, u64, SystemTime)>> {
        let mut entries = match tokio::fs::read_dir(&self.folder).await {
            Ok(entries) => entries,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error),
        };
        let mut found = None;
        while let Some(entry) = entries.next_entry().await? {
            let path = entry.path();
            if !matches_replay(&path, &self.suffix) || !entry.file_type().await?.is_file() {
                continue;
            }
            let meta = entry.metadata().await?;
            if meta.len() == 0 {
                continue;
            }
            if found.is_some() {
                return Ok(None);
            }
            found = Some((path, meta.len(), meta.modified()?));
        }
        Ok(found)
    }
}

fn matches_replay(path: &Path, suffix: &str) -> bool {
    path.extension().is_some_and(|ext| ext == "rofl")
        && path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .and_then(|stem| stem.strip_suffix(suffix))
            .is_some_and(|platform| {
                !platform.is_empty() && platform.bytes().all(|byte| byte.is_ascii_alphanumeric())
            })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn waits_for_exact_nonempty_stable_replay() -> std::io::Result<()> {
        let directory = tempfile::tempdir()?;
        let folder = directory.path().join("Replays");
        let mut watcher = ReplayWatcher::new(folder.clone(), 42);
        assert_eq!(watcher.scan().await?, None);
        tokio::fs::create_dir(&folder).await?;
        let replay = folder.join("EUW1-42.rofl");
        for name in ["EUW1-421.rofl", "EUW1-42.rofl.part", "EUW1-42.txt"] {
            tokio::fs::write(folder.join(name), b"ignored").await?;
        }
        tokio::fs::write(&replay, b"").await?;
        assert_eq!(watcher.scan().await?, None);
        tokio::fs::write(&replay, b"partial").await?;
        assert_eq!(watcher.scan().await?, None);
        tokio::fs::write(&replay, b"complete!").await?;
        assert_eq!(watcher.scan().await?, None);
        assert_eq!(watcher.scan().await?, Some(replay));
        Ok(())
    }

    #[tokio::test]
    async fn reports_directory_errors() -> std::io::Result<()> {
        let file = tempfile::NamedTempFile::new()?;
        let mut watcher = ReplayWatcher::new(file.path().into(), 42);
        // Windows reports a non-directory path as NotFound.
        assert!(watcher.scan().await.is_err() || cfg!(windows));
        Ok(())
    }
}
