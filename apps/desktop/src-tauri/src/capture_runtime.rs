use crate::{
    lcu::{Gameflow, OwnGame, Phase},
    live_capture::{Capture, LiveSource},
    replay_watcher::ReplayWatcher,
};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};
#[cfg(any(target_os = "windows", target_os = "macos"))]
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum CaptureStatus {
    #[default]
    Idle,
    Recording,
    Saved,
    Unavailable,
    SaveFailed,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ReplayStatus {
    #[default]
    Idle,
    Waiting,
    Ready,
    Failed,
}

#[derive(Clone, Copy, Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LcuStatus {
    phase: Option<Phase>,
    replay: ReplayStatus,
}

const REPLAY_TIMEOUT: Duration = Duration::from_secs(120);

struct Replay {
    game: OwnGame,
    watcher: ReplayWatcher,
    expires: Instant,
    capture_json: Option<PathBuf>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub(crate) struct CompletedReplay {
    pub(crate) game_id: String,
    pub(crate) rofl: PathBuf,
    pub(crate) json: PathBuf,
}

#[derive(Default)]
struct Monitor {
    active: Option<(OwnGame, Capture)>,
    last_finished: Option<OwnGame>,
    replay: Option<Replay>,
    capture_status: CaptureStatus,
    lcu_status: LcuStatus,
    ready_replay: Option<PathBuf>,
    ready_upload: Option<CompletedReplay>,
}

impl Monitor {
    async fn tick(
        &mut self,
        lcu: &impl Gameflow,
        live: &impl LiveSource,
        folder: &Path,
        recording_enabled: bool,
    ) {
        let phase = lcu.phase().await.ok();
        self.lcu_status.phase = phase;
        match phase {
            Some(Phase::InProgress) if recording_enabled => {
                if let Ok(game) = lcu.playing().await {
                    if self.last_finished != Some(game) {
                        self.capture(game, live, lcu).await;
                    }
                } else {
                    self.capture_status = CaptureStatus::Unavailable;
                }
            }
            Some(Phase::InProgress) => {
                if self.active.take().is_some() {
                    self.capture_status = CaptureStatus::Idle;
                }
            }
            Some(phase) if phase.ended() => {
                if let Some((game, _)) = &self.active
                    && lcu.confirm(*game).await == Ok(true)
                {
                    self.complete(lcu, folder).await;
                }
            }
            Some(_) => {
                if self.active.take().is_some() {
                    self.capture_status = CaptureStatus::Idle;
                }
            }
            None => self.capture_status = CaptureStatus::Unavailable,
        }
        self.poll_replay(lcu).await;
    }

    async fn capture(&mut self, game: OwnGame, live: &impl LiveSource, lcu: &impl Gameflow) {
        if self
            .active
            .as_ref()
            .is_some_and(|(current, _)| *current != game)
        {
            self.active = None;
        }
        let (_, capture) = self
            .active
            .get_or_insert_with(|| (game, Capture::new(game.id)));
        self.capture_status = CaptureStatus::Unavailable;
        if let Ok(sample) = live.sample().await
            && lcu.phase().await == Ok(Phase::InProgress)
        {
            capture.record(sample);
            self.capture_status = CaptureStatus::Recording;
        }
    }

    async fn complete(&mut self, lcu: &impl Gameflow, folder: &Path) {
        let Some((game, capture)) = self.active.take() else {
            return;
        };
        self.last_finished = Some(game);
        let saved = capture.save(folder).await;
        self.capture_status = match saved {
            Ok(true) => CaptureStatus::Saved,
            Ok(false) => CaptureStatus::Idle,
            Err(_) => CaptureStatus::SaveFailed,
        };
        let capture_json =
            matches!(saved, Ok(true)).then(|| folder.join(format!("{}.json", game.id)));
        self.ready_replay = None;
        self.ready_upload = None;
        self.replay = None;
        self.lcu_status.replay = ReplayStatus::Failed;
        if let Ok(folder) = lcu.replay_folder().await
            && lcu.confirm(game).await == Ok(true)
            && lcu.download(game).await.is_ok()
        {
            self.replay = Some(Replay {
                game,
                watcher: ReplayWatcher::new(folder, game.id),
                expires: Instant::now() + REPLAY_TIMEOUT,
                capture_json,
            });
            self.lcu_status.replay = ReplayStatus::Waiting;
        }
    }

    async fn poll_replay(&mut self, lcu: &impl Gameflow) {
        let Some(replay) = self.replay.as_mut() else {
            return;
        };
        let result = if Instant::now() >= replay.expires {
            Err(())
        } else if matches!(self.lcu_status.phase, Some(Phase::InProgress) | None) {
            return;
        } else {
            match lcu.replay_ready(replay.game).await {
                Ok(true) => replay.watcher.scan().await.map_err(|_| ()),
                Ok(false) | Err(crate::riot_http::LocalError::Unavailable) => Ok(None),
                Err(crate::riot_http::LocalError::Invalid) => Err(()),
            }
        };
        match result {
            Ok(Some(path)) => {
                if let (Some(game_id), Some(json)) =
                    (full_game_id(&path), replay.capture_json.clone())
                {
                    self.ready_upload = Some(CompletedReplay {
                        game_id,
                        rofl: path.clone(),
                        json,
                    });
                }
                self.ready_replay = Some(path);
                self.lcu_status.replay = ReplayStatus::Ready;
                self.replay = None;
            }
            Ok(None) => {}
            Err(()) => {
                self.lcu_status.replay = ReplayStatus::Failed;
                self.replay = None;
            }
        }
    }
    fn ready_upload(&self) -> Option<CompletedReplay> {
        self.ready_upload.clone()
    }

    #[cfg(any(target_os = "windows", target_os = "macos"))]
    fn clear_ready_upload(&mut self, game_id: &str) {
        if self
            .ready_upload
            .as_ref()
            .is_some_and(|upload| upload.game_id == game_id)
        {
            self.ready_upload = None;
        }
    }
}

fn full_game_id(path: &Path) -> Option<String> {
    let stem = path.file_stem()?.to_str()?;
    let (platform, id) = stem.split_once('-')?;
    if platform.is_empty()
        || !platform.bytes().all(|byte| byte.is_ascii_alphanumeric())
        || id.is_empty()
        || !id.bytes().all(|byte| byte.is_ascii_digit())
    {
        return None;
    }
    Some(format!("{platform}_{id}"))
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
fn unix_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) mod native {
    use super::*;
    use crate::{
        api_upload::ApiUploadTransport,
        keychain,
        lcu::{Lcu, Lockfile, Socket, phase_notice},
        live_capture::LiveClient,
        platform, riot_http,
        settings::DesktopSettings,
        upload_queue::{ReplayFiles, UploadQueue},
    };
    use tokio::sync::watch;

    const POLL_INTERVAL: Duration = Duration::from_secs(4);
    const DISCOVERY_INTERVAL: Duration = Duration::from_secs(8);

    struct UploadRuntime {
        queue: UploadQueue,
        transport: ApiUploadTransport,
    }

    impl UploadRuntime {
        async fn open(folder: &Path, settings: &DesktopSettings) -> Option<Self> {
            if !settings.sync_enabled || !settings.upload_configured {
                return None;
            }
            let base_url = settings.api_base_url.as_deref()?;
            let token = match tokio::task::spawn_blocking(keychain::read_token).await {
                Ok(Ok(Some(token))) => token,
                Ok(Ok(None)) => {
                    log::warn!("upload queue disabled: API token is not in the OS keychain");
                    return None;
                }
                Ok(Err(_)) | Err(_) => {
                    log::warn!("upload queue disabled: OS keychain is unavailable");
                    return None;
                }
            };
            let transport = ApiUploadTransport::new(base_url, token)?;
            match UploadQueue::open(folder.join("upload-queue.json")).await {
                Ok(queue) => Some(Self { queue, transport }),
                Err(error) => {
                    log::error!("upload queue disabled: {error}");
                    None
                }
            }
        }
    }

    pub(crate) struct Runtime {
        pub(crate) status: watch::Receiver<(CaptureStatus, LcuStatus)>,
        pub(crate) task: tauri::async_runtime::JoinHandle<()>,
    }

    impl Drop for Runtime {
        fn drop(&mut self) {
            self.task.abort();
        }
    }

    pub(crate) fn start(folder: PathBuf, settings: watch::Receiver<DesktopSettings>) -> Runtime {
        let (tx, status) = watch::channel((CaptureStatus::Idle, LcuStatus::default()));
        let task = tauri::async_runtime::spawn(run(folder, settings, tx));
        Runtime { status, task }
    }

    async fn run(
        folder: PathBuf,
        mut settings_rx: watch::Receiver<DesktopSettings>,
        tx: watch::Sender<(CaptureStatus, LcuStatus)>,
    ) {
        let Ok(client) = riot_http::client() else {
            tx.send_replace((CaptureStatus::Unavailable, LcuStatus::default()));
            return;
        };
        let live = LiveClient(client.clone());
        let mut monitor = Monitor::default();
        let mut uploads: Option<UploadRuntime> = None;
        let mut applied_settings: Option<DesktopSettings> = None;
        let mut upload_retry_at: Option<Instant> = None;
        let mut discovery = Instant::now();
        let mut connection: Option<Lcu> = None;
        let mut socket: Option<Socket> = None;
        loop {
            let settings = settings_rx.borrow_and_update().clone();
            if applied_settings.as_ref() != Some(&settings) {
                uploads = None;
                upload_retry_at = None;
                applied_settings = Some(settings.clone());
            }
            if uploads.is_none()
                && settings.sync_enabled
                && upload_retry_at.is_none_or(|retry_at| Instant::now() >= retry_at)
            {
                uploads = UploadRuntime::open(&folder, &settings).await;
                if uploads.is_none() {
                    upload_retry_at = Some(Instant::now() + Duration::from_secs(30));
                }
            }
            if Instant::now() >= discovery {
                discovery = Instant::now() + DISCOVERY_INTERVAL;
                let lock = match platform::lockfile().await {
                    Some((pid, path)) => Lockfile::read(&path, pid).await.ok(),
                    None => None,
                };
                match lock {
                    Some(lock)
                        if connection
                            .as_ref()
                            .is_some_and(|lcu| lcu.same_client(&lock)) => {}
                    Some(lock) => {
                        if connection.is_some() {
                            monitor = Monitor::default();
                        }
                        connection = Some(Lcu::new(client.clone(), lock));
                        socket = None;
                    }
                    None => {
                        if connection.take().is_some() {
                            monitor = Monitor::default();
                        }
                        socket = None;
                    }
                }
                if let Some(lcu) = &connection
                    && socket.is_none()
                {
                    socket = lcu.subscribe().await.ok();
                }
            }
            if let Some(lcu) = &connection {
                monitor
                    .tick(lcu, &live, &folder, settings.recording_enabled)
                    .await;
            }
            if let Some(upload) = &mut uploads {
                if let Some(done) = monitor.ready_upload() {
                    let files = ReplayFiles {
                        rofl: done.rofl,
                        json: done.json,
                    };
                    if upload
                        .queue
                        .enqueue(done.game_id.clone(), files, unix_ms())
                        .await
                        .is_ok()
                    {
                        monitor.clear_ready_upload(&done.game_id);
                    }
                }
                if let Err(error) = upload
                    .queue
                    .process_next(&upload.transport, unix_ms())
                    .await
                {
                    log::warn!("upload queue processing failed: {error}");
                }
            }
            tx.send_replace((monitor.capture_status, monitor.lcu_status));
            match socket.as_mut() {
                Some(stream) => {
                    if matches!(
                        tokio::time::timeout(POLL_INTERVAL, phase_notice(stream)).await,
                        Ok(Err(_))
                    ) {
                        socket = None;
                    }
                }
                None => tokio::time::sleep(POLL_INTERVAL).await,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{live_capture::Sample, riot_http::LocalError};
    use std::cell::Cell;

    const GAME: OwnGame = OwnGame { id: 42, account: 7 };

    struct GameflowFixture {
        phase: Cell<Phase>,
        ownership: Cell<bool>,
        downloads: Cell<u32>,
        folder: PathBuf,
    }

    impl Gameflow for GameflowFixture {
        async fn phase(&self) -> Result<Phase, LocalError> {
            Ok(self.phase.get())
        }
        async fn playing(&self) -> Result<OwnGame, LocalError> {
            Ok(GAME)
        }
        async fn confirm(&self, game: OwnGame) -> Result<bool, LocalError> {
            Ok(self.phase.get().ended() && game == GAME && self.ownership.get())
        }
        async fn download(&self, game: OwnGame) -> Result<(), LocalError> {
            assert_eq!(game, GAME);
            assert!(self.phase.get().ended());
            self.downloads.set(self.downloads.get() + 1);
            Ok(())
        }
        async fn replay_folder(&self) -> Result<PathBuf, LocalError> {
            Ok(self.folder.clone())
        }
        async fn replay_ready(&self, _: OwnGame) -> Result<bool, LocalError> {
            Ok(true)
        }
    }

    struct LiveFixture {
        samples: Cell<u32>,
        unavailable: bool,
    }

    impl LiveSource for LiveFixture {
        async fn sample(&self) -> Result<Sample, LocalError> {
            self.samples.set(self.samples.get() + 1);
            if self.unavailable {
                Err(LocalError::Unavailable)
            } else {
                Ok(Sample::fixture())
            }
        }
    }

    #[tokio::test]
    async fn persists_only_after_confirmed_end_and_downloads_once()
    -> Result<(), Box<dyn std::error::Error>> {
        let root = tempfile::tempdir()?;
        let captures = root.path().join("captures");
        let lcu = GameflowFixture {
            phase: Cell::new(Phase::WaitingForStats),
            ownership: Cell::new(false),
            downloads: Cell::new(0),
            folder: root.path().join("replays"),
        };
        let live = LiveFixture {
            samples: Cell::new(0),
            unavailable: false,
        };
        let mut monitor = Monitor::default();
        monitor.tick(&lcu, &live, &captures, true).await;
        assert_eq!(live.samples.get(), 0);
        lcu.phase.set(Phase::InProgress);
        monitor.tick(&lcu, &live, &captures, true).await;
        assert_eq!(monitor.capture_status, CaptureStatus::Recording);
        assert!(!captures.exists());

        lcu.phase.set(Phase::PreEndOfGame);
        monitor.tick(&lcu, &live, &captures, true).await;
        assert!(!captures.exists());
        assert_eq!(lcu.downloads.get(), 0);

        lcu.ownership.set(true);
        lcu.phase.set(Phase::EndOfGame);
        monitor.tick(&lcu, &live, &captures, true).await;
        let data: serde_json::Value =
            serde_json::from_slice(&tokio::fs::read(captures.join("42.json")).await?)?;
        assert_eq!(data["points"][0]["gameTime"], 10.0);
        assert_eq!(monitor.capture_status, CaptureStatus::Saved);
        assert_eq!(monitor.lcu_status.replay, ReplayStatus::Waiting);
        tokio::fs::create_dir(&lcu.folder).await?;
        let replay = lcu.folder.join("EUW1-42.rofl");
        tokio::fs::write(&replay, b"fixture").await?;
        monitor.tick(&lcu, &live, &captures, true).await;
        monitor.tick(&lcu, &live, &captures, true).await;
        assert_eq!(monitor.ready_replay, Some(replay.clone()));
        assert_eq!(
            monitor.ready_upload(),
            Some(CompletedReplay {
                game_id: "EUW1_42".into(),
                rofl: replay,
                json: captures.join("42.json"),
            }),
        );
        assert_eq!(monitor.lcu_status.replay, ReplayStatus::Ready);
        assert_eq!(live.samples.get(), 1);
        assert_eq!(lcu.downloads.get(), 1);
        Ok(())
    }

    #[test]
    fn derives_match_id_only_from_platform_dash_numeric_replay_names() {
        assert_eq!(
            full_game_id(Path::new("EUW1-42.rofl")).as_deref(),
            Some("EUW1_42")
        );
        assert_eq!(
            full_game_id(Path::new("EUN1-4036262097.rofl")).as_deref(),
            Some("EUN1_4036262097")
        );
        assert_eq!(full_game_id(Path::new("EUW1_42.rofl")), None);
        assert_eq!(full_game_id(Path::new("-42.rofl")), None);
        assert_eq!(full_game_id(Path::new("EUW1-abc.rofl")), None);
    }

    #[tokio::test]
    async fn disabling_recording_stops_capture_immediately_without_end_write() {
        let root = tempfile::tempdir().unwrap();
        let captures = root.path().join("captures");
        let lcu = GameflowFixture {
            phase: Cell::new(Phase::InProgress),
            ownership: Cell::new(true),
            downloads: Cell::new(0),
            folder: root.path().join("replays"),
        };
        let live = LiveFixture {
            samples: Cell::new(0),
            unavailable: false,
        };
        let mut monitor = Monitor::default();
        monitor.tick(&lcu, &live, &captures, true).await;
        assert_eq!(monitor.capture_status, CaptureStatus::Recording);
        monitor.tick(&lcu, &live, &captures, false).await;
        assert_eq!(monitor.capture_status, CaptureStatus::Idle);
        lcu.phase.set(Phase::EndOfGame);
        monitor.tick(&lcu, &live, &captures, false).await;
        assert!(!captures.exists());
        assert_eq!(lcu.downloads.get(), 0);
    }

    #[tokio::test]
    async fn unavailable_live_client_leaves_no_empty_capture() -> std::io::Result<()> {
        let root = tempfile::tempdir()?;
        let folder = root.path().join("capture");
        let lcu = GameflowFixture {
            phase: Cell::new(Phase::InProgress),
            ownership: Cell::new(true),
            downloads: Cell::new(0),
            folder: root.path().join("replays"),
        };
        let live = LiveFixture {
            samples: Cell::new(0),
            unavailable: true,
        };
        let mut monitor = Monitor::default();
        monitor.tick(&lcu, &live, &folder, true).await;
        assert_eq!(monitor.capture_status, CaptureStatus::Unavailable);
        lcu.phase.set(Phase::WaitingForStats);
        monitor.tick(&lcu, &live, &folder, true).await;
        assert_eq!(monitor.capture_status, CaptureStatus::Idle);
        assert!(!folder.exists());
        assert_eq!(lcu.downloads.get(), 1);
        monitor.replay.as_mut().unwrap().expires = Instant::now();
        monitor.tick(&lcu, &live, &folder, true).await;
        assert_eq!(monitor.lcu_status.replay, ReplayStatus::Failed);
        Ok(())
    }
}
