use serde::{Deserialize, Serialize};
use std::{
    collections::BTreeMap,
    fs::File,
    io::{self, Read, Write},
    path::{Path, PathBuf},
};

const MAX_ATTEMPTS: u8 = 6;
const FIRST_DELAY_MS: u64 = 5_000;
const MAX_JOURNAL_BYTES: u64 = 4 * 1024 * 1024;

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum UploadState {
    Pending,
    Completed,
    Failed,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
pub struct ReplayFiles {
    pub rofl: PathBuf,
    pub json: PathBuf,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
pub struct UploadJob {
    pub game_id: String,
    pub files: ReplayFiles,
    pub state: UploadState,
    pub retry_count: u8,
    pub next_attempt_at: Option<u64>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum UploadFailure {
    Retryable,
    Permanent,
}

pub trait UploadTransport {
    fn upload(
        &self,
        game_id: &str,
        files: &ReplayFiles,
    ) -> impl Future<Output = Result<(), UploadFailure>> + Send;
}

pub struct UploadQueue {
    journal: PathBuf,
    jobs: BTreeMap<String, UploadJob>,
}

impl UploadQueue {
    pub async fn open(journal: PathBuf) -> io::Result<Self> {
        let path = journal.clone();
        let jobs = tokio::task::spawn_blocking(move || load(&path))
            .await
            .map_err(io::Error::other)??;
        Ok(Self { journal, jobs })
    }

    pub fn job(&self, game_id: &str) -> Option<&UploadJob> {
        self.jobs.get(game_id)
    }

    pub async fn enqueue(
        &mut self,
        game_id: String,
        files: ReplayFiles,
        now_ms: u64,
    ) -> io::Result<bool> {
        if !valid_id(&game_id) || !valid_files(&files) {
            return Err(io::Error::new(
                io::ErrorKind::InvalidInput,
                "invalid replay job",
            ));
        }
        if self.jobs.contains_key(&game_id) {
            return Ok(false);
        }
        let mut jobs = self.jobs.clone();
        jobs.insert(
            game_id.clone(),
            UploadJob {
                game_id,
                files,
                state: UploadState::Pending,
                retry_count: 0,
                next_attempt_at: Some(now_ms),
            },
        );
        self.commit(jobs).await?;
        Ok(true)
    }

    pub async fn process_next(
        &mut self,
        transport: &impl UploadTransport,
        now_ms: u64,
    ) -> io::Result<bool> {
        let Some(next) = self
            .jobs
            .values()
            .filter(|job| {
                job.state == UploadState::Pending
                    && job.next_attempt_at.is_some_and(|at| at <= now_ms)
            })
            .min_by_key(|job| (job.next_attempt_at, &job.game_id))
        else {
            return Ok(false);
        };
        let mut job = next.clone();
        match transport.upload(&job.game_id, &job.files).await {
            Ok(()) => {
                job.state = UploadState::Completed;
                job.next_attempt_at = None;
            }
            Err(error) => {
                job.retry_count += 1;
                if error == UploadFailure::Permanent || job.retry_count >= MAX_ATTEMPTS {
                    job.state = UploadState::Failed;
                    job.next_attempt_at = None;
                } else {
                    let delay = FIRST_DELAY_MS << (job.retry_count - 1);
                    job.next_attempt_at = Some(now_ms.saturating_add(delay));
                }
            }
        }
        let mut jobs = self.jobs.clone();
        jobs.insert(job.game_id.clone(), job);
        self.commit(jobs).await?;
        Ok(true)
    }

    async fn commit(&mut self, jobs: BTreeMap<String, UploadJob>) -> io::Result<()> {
        let path = self.journal.clone();
        self.jobs = tokio::task::spawn_blocking(move || {
            persist(&path, &jobs)?;
            Ok::<_, io::Error>(jobs)
        })
        .await
        .map_err(io::Error::other)??;
        Ok(())
    }
}

fn valid_id(id: &str) -> bool {
    let Some((platform, game)) = id.split_once('_') else {
        return false;
    };
    (2..=8).contains(&platform.len())
        && platform
            .bytes()
            .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
        && (1..=19).contains(&game.len())
        && !game.starts_with('0')
        && game.bytes().all(|b| b.is_ascii_digit())
}

fn valid_files(files: &ReplayFiles) -> bool {
    files.rofl.is_absolute()
        && files.rofl.extension().is_some_and(|ext| ext == "rofl")
        && files.json.is_absolute()
        && files.json.extension().is_some_and(|ext| ext == "json")
}

fn load(path: &Path) -> io::Result<BTreeMap<String, UploadJob>> {
    let file = match File::open(path) {
        Ok(file) => file,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(BTreeMap::new()),
        Err(error) => return Err(error),
    };
    let mut bytes = Vec::new();
    file.take(MAX_JOURNAL_BYTES + 1).read_to_end(&mut bytes)?;
    if bytes.len() as u64 > MAX_JOURNAL_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "upload journal too large",
        ));
    }
    let jobs: BTreeMap<String, UploadJob> = serde_json::from_slice(&bytes)?;
    if jobs.iter().any(|(id, job)| {
        id != &job.game_id
            || !valid_id(id)
            || !valid_files(&job.files)
            || job.retry_count > MAX_ATTEMPTS
            || (job.state == UploadState::Pending) != job.next_attempt_at.is_some()
            || (job.state == UploadState::Pending && job.retry_count >= MAX_ATTEMPTS)
    }) {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "invalid upload journal",
        ));
    }
    Ok(jobs)
}

fn persist(path: &Path, jobs: &BTreeMap<String, UploadJob>) -> io::Result<()> {
    let parent = path
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    let bytes = serde_json::to_vec(jobs)?;
    if bytes.len() as u64 > MAX_JOURNAL_BYTES {
        return Err(io::Error::new(
            io::ErrorKind::InvalidData,
            "upload journal too large",
        ));
    }
    std::fs::create_dir_all(parent)?;
    let mut temporary = tempfile::NamedTempFile::new_in(parent)?;
    temporary.write_all(&bytes)?;
    temporary.as_file().sync_all()?;
    temporary.persist(path).map_err(|error| error.error)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicUsize, Ordering};

    struct Transport {
        result: Result<(), UploadFailure>,
        calls: AtomicUsize,
    }

    impl Transport {
        fn new(result: Result<(), UploadFailure>) -> Self {
            Self {
                result,
                calls: AtomicUsize::new(0),
            }
        }
    }

    impl UploadTransport for Transport {
        async fn upload(&self, id: &str, files: &ReplayFiles) -> Result<(), UploadFailure> {
            assert_eq!(id, "EUW1_42");
            assert!(valid_files(files));
            self.calls.fetch_add(1, Ordering::Relaxed);
            self.result
        }
    }

    fn files(folder: &Path) -> ReplayFiles {
        ReplayFiles {
            rofl: folder.join("EUW1-42.rofl"),
            json: folder.join("42.json"),
        }
    }

    #[tokio::test]
    async fn persists_and_deduplicates_pending_and_completed_jobs() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let journal = folder.path().join("queue.json");
        let mut queue = UploadQueue::open(journal.clone()).await?;
        let id = "EUW1_42";
        let files = files(folder.path());
        let transport = Transport::new(Ok(()));
        assert!(!queue.process_next(&transport, 0).await?);
        assert!(queue.enqueue(id.into(), files.clone(), 10).await?);
        drop(queue);
        let mut queue = UploadQueue::open(journal.clone()).await?;
        assert!(!queue.enqueue(id.into(), files.clone(), 0).await?);
        assert!(!queue.process_next(&transport, 9).await?);
        assert!(queue.process_next(&transport, 10).await?);
        drop(queue);
        let mut queue = UploadQueue::open(journal).await?;
        assert_eq!(
            queue.job(id).map(|job| job.state),
            Some(UploadState::Completed)
        );
        assert!(!queue.enqueue(id.into(), files, 11).await?);
        assert!(!queue.process_next(&transport, 12).await?);
        assert_eq!(transport.calls.load(Ordering::Relaxed), 1);
        Ok(())
    }

    #[tokio::test]
    async fn persists_backoff_and_limits_attempts() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let journal = folder.path().join("queue.json");
        let id = "EUW1_42";
        let mut queue = UploadQueue::open(journal.clone()).await?;
        queue.enqueue(id.into(), files(folder.path()), 10).await?;
        let transport = Transport::new(Err(UploadFailure::Retryable));
        let mut now = 10;
        for attempt in 1..=MAX_ATTEMPTS {
            assert!(queue.process_next(&transport, now).await?);
            drop(queue);
            queue = UploadQueue::open(journal.clone()).await?;
            let job = queue
                .job(id)
                .ok_or_else(|| io::Error::other("missing fixture job"))?;
            assert_eq!(job.retry_count, attempt);
            if attempt < MAX_ATTEMPTS {
                now += FIRST_DELAY_MS << (attempt - 1);
                assert_eq!(job.next_attempt_at, Some(now));
                assert!(!queue.process_next(&transport, now - 1).await?);
            } else {
                assert_eq!(job.state, UploadState::Failed);
                assert_eq!(job.next_attempt_at, None);
            }
        }
        assert!(!queue.process_next(&transport, u64::MAX).await?);
        assert_eq!(
            transport.calls.load(Ordering::Relaxed),
            usize::from(MAX_ATTEMPTS)
        );
        Ok(())
    }

    #[tokio::test]
    async fn rejects_corruption_and_invalid_jobs_and_stops_on_permanent_error() -> io::Result<()> {
        let folder = tempfile::tempdir()?;
        let journal = folder.path().join("queue.json");
        let mut queue = UploadQueue::open(journal.clone()).await?;
        assert!(
            queue
                .enqueue("../42".into(), files(folder.path()), 0)
                .await
                .is_err()
        );
        queue
            .enqueue("EUW1_42".into(), files(folder.path()), 0)
            .await?;
        assert!(
            queue
                .process_next(&Transport::new(Err(UploadFailure::Permanent)), 0)
                .await?
        );
        assert_eq!(
            queue.job("EUW1_42").map(|job| job.state),
            Some(UploadState::Failed)
        );
        tokio::fs::write(&journal, b"not JSON").await?;
        assert!(UploadQueue::open(journal).await.is_err());
        Ok(())
    }
}
