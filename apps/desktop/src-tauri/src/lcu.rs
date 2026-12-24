use crate::riot_http::LocalError;
#[cfg(any(target_os = "windows", target_os = "macos"))]
use crate::riot_http::{TIMEOUT, json, send, tls};
#[cfg(any(target_os = "windows", target_os = "macos"))]
use futures_util::{SinkExt, StreamExt};
use serde::Deserialize;
use std::path::{Path, PathBuf};
use tokio::io::AsyncReadExt;
#[cfg(any(target_os = "windows", target_os = "macos"))]
use tokio_tungstenite::{
    Connector, MaybeTlsStream, WebSocketStream, connect_async_tls_with_config,
    tungstenite::{Message, client::IntoClientRequest, protocol::WebSocketConfig},
};

const PHASE_TOPIC: &str = "OnJsonApiEvent_lol-gameflow_v1_gameflow-phase";
const MAX_LOCKFILE: usize = 1024;

#[derive(PartialEq, Eq)]
pub(crate) struct Lockfile {
    pid: u32,
    port: u16,
    password: String,
}

impl Lockfile {
    pub(crate) async fn read(path: &Path, expected_pid: u32) -> Result<Self, LocalError> {
        let file = tokio::fs::File::open(path)
            .await
            .map_err(|_| LocalError::Unavailable)?;
        let mut contents = String::new();
        file.take(MAX_LOCKFILE as u64 + 1)
            .read_to_string(&mut contents)
            .await
            .map_err(|_| LocalError::Invalid)?;
        let lockfile = Self::parse(&contents)?;
        if lockfile.pid != expected_pid {
            return Err(LocalError::Invalid);
        }
        Ok(lockfile)
    }

    fn parse(contents: &str) -> Result<Self, LocalError> {
        if contents.len() > MAX_LOCKFILE {
            return Err(LocalError::Invalid);
        }
        let parts: Vec<&str> = contents.trim_end_matches(['\r', '\n']).split(':').collect();
        let ["LeagueClient", pid, port, password, "https"] = parts.as_slice() else {
            return Err(LocalError::Invalid);
        };
        let pid = pid
            .parse()
            .ok()
            .filter(|pid| *pid != 0)
            .ok_or(LocalError::Invalid)?;
        let port = port
            .parse()
            .ok()
            .filter(|port| *port != 0 && *port != 2999)
            .ok_or(LocalError::Invalid)?;
        if password.is_empty() || !password.bytes().all(|b| b.is_ascii_graphic()) {
            return Err(LocalError::Invalid);
        }
        Ok(Self {
            pid,
            port,
            password: (*password).into(),
        })
    }
}

#[derive(Clone, Copy, Debug, Deserialize, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all(serialize = "camelCase"))]
pub(crate) enum Phase {
    InProgress,
    EndOfGame,
    WaitingForStats,
    PreEndOfGame,
    #[serde(other)]
    Other,
}

impl Phase {
    pub(crate) fn ended(self) -> bool {
        matches!(
            self,
            Self::EndOfGame | Self::WaitingForStats | Self::PreEndOfGame
        )
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
struct GameData {
    game_id: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
struct Session {
    phase: Phase,
    game_data: GameData,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct OwnGame {
    pub(crate) id: u64,
    pub(crate) account: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
struct Summoner {
    summoner_id: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
struct GameStats {
    game_id: u64,
    summoner_id: u64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
struct ReplayMetadata {
    game_id: u64,
    state: String,
}

pub(crate) trait Gameflow {
    async fn phase(&self) -> Result<Phase, LocalError>;
    async fn playing(&self) -> Result<OwnGame, LocalError>;
    async fn confirm(&self, game: OwnGame) -> Result<bool, LocalError>;
    async fn download(&self, game: OwnGame) -> Result<(), LocalError>;
    async fn replay_folder(&self) -> Result<PathBuf, LocalError>;
    async fn replay_ready(&self, game: OwnGame) -> Result<bool, LocalError>;
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) struct Lcu {
    client: reqwest::Client,
    lockfile: Lockfile,
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) type Socket = WebSocketStream<MaybeTlsStream<tokio::net::TcpStream>>;

#[cfg(any(target_os = "windows", target_os = "macos"))]
impl Lcu {
    pub(crate) fn new(client: reqwest::Client, lockfile: Lockfile) -> Self {
        Self { client, lockfile }
    }

    pub(crate) fn same_client(&self, lockfile: &Lockfile) -> bool {
        &self.lockfile == lockfile
    }

    fn get(&self, path: &str) -> reqwest::RequestBuilder {
        self.client
            .get(format!("https://127.0.0.1:{}{path}", self.lockfile.port))
            .basic_auth("riot", Some(&self.lockfile.password))
    }

    pub(crate) async fn subscribe(&self) -> Result<Socket, LocalError> {
        let mut request = format!("wss://127.0.0.1:{}/", self.lockfile.port)
            .into_client_request()
            .map_err(|_| LocalError::Invalid)?;
        let auth = self.get("/").build().map_err(|_| LocalError::Invalid)?;
        request.headers_mut().insert(
            reqwest::header::AUTHORIZATION,
            auth.headers()
                .get(reqwest::header::AUTHORIZATION)
                .ok_or(LocalError::Invalid)?
                .clone(),
        );
        let config = WebSocketConfig::default()
            .max_message_size(Some(64 * 1024))
            .max_frame_size(Some(64 * 1024));
        let connector = Connector::NativeTls(tls()?);
        tokio::time::timeout(TIMEOUT, async {
            let (mut socket, _) =
                connect_async_tls_with_config(request, Some(config), false, Some(connector))
                    .await
                    .map_err(|_| LocalError::Unavailable)?;
            socket
                .send(Message::Text(format!(r#"[5,"{PHASE_TOPIC}"]"#).into()))
                .await
                .map_err(|_| LocalError::Unavailable)?;
            Ok(socket)
        })
        .await
        .map_err(|_| LocalError::Unavailable)?
    }
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) async fn phase_notice(socket: &mut Socket) -> Result<(), LocalError> {
    while let Some(message) = socket.next().await {
        match message.map_err(|_| LocalError::Unavailable)? {
            Message::Text(text) if is_phase_notice(&text) => return Ok(()),
            Message::Close(_) => break,
            _ => {}
        }
    }
    Err(LocalError::Unavailable)
}

fn is_phase_notice(text: &str) -> bool {
    serde_json::from_str::<(u32, &str, serde::de::IgnoredAny)>(text)
        .is_ok_and(|(code, topic, _)| code == 8 && topic == PHASE_TOPIC)
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
impl Gameflow for Lcu {
    async fn phase(&self) -> Result<Phase, LocalError> {
        json(self.get("/lol-gameflow/v1/gameflow-phase")).await
    }

    async fn playing(&self) -> Result<OwnGame, LocalError> {
        let (session, summoner): (Session, Summoner) = tokio::try_join!(
            json(self.get("/lol-gameflow/v1/session")),
            json(self.get("/lol-summoner/v1/current-summoner")),
        )?;
        if session.phase != Phase::InProgress
            || session.game_data.game_id == 0
            || summoner.summoner_id == 0
        {
            return Err(LocalError::Invalid);
        }
        Ok(OwnGame {
            id: session.game_data.game_id,
            account: summoner.summoner_id,
        })
    }

    async fn confirm(&self, game: OwnGame) -> Result<bool, LocalError> {
        let (phase, stats, summoner): (Phase, GameStats, Summoner) = tokio::try_join!(
            self.phase(),
            json(self.get("/lol-end-of-game/v1/eog-stats-block")),
            json(self.get("/lol-summoner/v1/current-summoner")),
        )?;
        Ok(phase.ended()
            && stats.game_id == game.id
            && stats.summoner_id == game.account
            && summoner.summoner_id == game.account)
    }

    async fn download(&self, game: OwnGame) -> Result<(), LocalError> {
        send(
            self.client
                .post(format!(
                    "https://127.0.0.1:{}/lol-replays/v1/rofls/{}/download",
                    self.lockfile.port, game.id
                ))
                .basic_auth("riot", Some(&self.lockfile.password))
                .json(&serde_json::json!({"componentType": "post-game"})),
        )
        .await
        .map(|_| ())
    }

    async fn replay_folder(&self) -> Result<PathBuf, LocalError> {
        let path: PathBuf = json(self.get("/lol-replays/v1/rofls/path")).await?;
        if !path.is_absolute() {
            return Err(LocalError::Invalid);
        }
        Ok(path)
    }

    async fn replay_ready(&self, game: OwnGame) -> Result<bool, LocalError> {
        let replay: ReplayMetadata =
            json(self.get(&format!("/lol-replays/v1/metadata/{}", game.id))).await?;
        if replay.game_id != game.id
            || matches!(
                replay.state.as_str(),
                "error" | "incompatible" | "missingOrExpired" | "unsupported"
            )
        {
            return Err(LocalError::Invalid);
        }
        Ok(matches!(replay.state.as_str(), "found" | "watch"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn rejects_stale_or_oversized_lockfiles() -> std::io::Result<()> {
        let file = tempfile::NamedTempFile::new()?;
        tokio::fs::write(file.path(), b"LeagueClient:18:63000:test-fixture:https").await?;
        assert!(Lockfile::read(file.path(), 18).await.is_ok());
        assert!(matches!(
            Lockfile::read(file.path(), 19).await,
            Err(LocalError::Invalid)
        ));
        tokio::fs::write(file.path(), vec![b'x'; MAX_LOCKFILE + 1]).await?;
        assert!(matches!(
            Lockfile::read(file.path(), 18).await,
            Err(LocalError::Invalid)
        ));
        Ok(())
    }

    #[test]
    fn validates_lockfile_without_displaying_credentials() {
        assert!(Lockfile::parse("LeagueClient:18:63000:test-fixture:https\r\n").is_ok());
        for raw in [
            "",
            "LeagueClient:18:0:x:https",
            "LeagueClient:18:2999:x:https",
            "LeagueClient:18:70000:x:https",
            "LeagueClient:18:42::https",
            "LeagueClient:18:42:x:http",
            "LeagueClient:18:42:x:https:remote",
        ] {
            assert!(matches!(Lockfile::parse(raw), Err(LocalError::Invalid)));
        }
    }

    #[test]
    fn accepts_only_gameflow_notifications() {
        assert!(is_phase_notice(
            r#"[8,"OnJsonApiEvent_lol-gameflow_v1_gameflow-phase",{"data":"EndOfGame"}]"#
        ));
        assert!(!is_phase_notice(
            r#"[8,"OnJsonApiEvent",{"data":"EndOfGame"}]"#
        ));
        assert!(!is_phase_notice(""));
    }
}
