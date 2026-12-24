use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::Path;

#[cfg(any(target_os = "windows", target_os = "macos"))]
const LIVE: &str = "https://127.0.0.1:2999/liveclientdata";
const MAX_POINTS: usize = 7_200;
const MAX_EVENTS: usize = 4_096;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
struct ActivePlayer {
    riot_id: String,
    current_gold: f64,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct Scores {
    creep_score: u32,
    kills: u32,
    deaths: u32,
    assists: u32,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
#[cfg(any(target_os = "windows", target_os = "macos"))]
struct GameTime {
    game_time: f64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Events {
    events: Vec<LiveEvent>,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all(deserialize = "PascalCase", serialize = "camelCase"))]
struct LiveEvent {
    #[serde(rename(deserialize = "EventID"))]
    event_id: u32,
    event_name: String,
    event_time: f64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct Point {
    game_time: f64,
    current_gold: f64,
    scores: Scores,
}

#[derive(Debug)]
pub(crate) struct Sample {
    point: Point,
    events: Vec<LiveEvent>,
}

#[cfg(test)]
impl Sample {
    pub(crate) fn fixture() -> Self {
        Self {
            point: Point {
                game_time: 10.0,
                current_gold: 50.0,
                scores: Scores {
                    creep_score: 1,
                    kills: 0,
                    deaths: 0,
                    assists: 0,
                },
            },
            events: Vec::new(),
        }
    }
}

pub(crate) trait LiveSource {
    async fn sample(&self) -> Result<Sample, crate::riot_http::LocalError>;
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) struct LiveClient(pub(crate) reqwest::Client);

#[cfg(any(target_os = "windows", target_os = "macos"))]
impl LiveSource for LiveClient {
    async fn sample(&self) -> Result<Sample, crate::riot_http::LocalError> {
        use crate::riot_http::json;

        let player: ActivePlayer = json(self.0.get(format!("{LIVE}/activeplayer"))).await?;
        if player.riot_id.is_empty() {
            return Err(crate::riot_http::LocalError::Invalid);
        }
        let (scores, time, events): (Scores, GameTime, Events) = tokio::try_join!(
            json(
                self.0
                    .get(format!("{LIVE}/playerscores"))
                    .query(&[("riotId", player.riot_id)])
            ),
            json(self.0.get(format!("{LIVE}/gamestats"))),
            json(self.0.get(format!("{LIVE}/eventdata"))),
        )?;
        Ok(Sample {
            point: Point {
                game_time: time.game_time,
                current_gold: player.current_gold,
                scores,
            },
            events: events.events,
        })
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Capture {
    game_id: u64,
    points: Vec<Point>,
    events: BTreeMap<u32, LiveEvent>,
}

impl Capture {
    pub(crate) fn new(game_id: u64) -> Self {
        Self {
            game_id,
            points: Vec::new(),
            events: BTreeMap::new(),
        }
    }

    pub(crate) fn record(&mut self, sample: Sample) {
        if sample.point.game_time < 0.0
            || self
                .points
                .last()
                .is_some_and(|p| p.game_time >= sample.point.game_time)
        {
            return;
        }
        if self.points.len() < MAX_POINTS {
            self.points.push(sample.point);
        }
        for event in sample.events {
            if self.events.len() == MAX_EVENTS {
                break;
            }
            if matches!(
                event.event_name.as_str(),
                "GameStart"
                    | "MinionsSpawning"
                    | "FirstBlood"
                    | "TurretKilled"
                    | "InhibKilled"
                    | "DragonKill"
                    | "BaronKill"
                    | "HeraldKill"
                    | "GameEnd"
            ) {
                self.events.entry(event.event_id).or_insert(event);
            }
        }
    }

    pub(crate) async fn save(&self, folder: &Path) -> std::io::Result<bool> {
        if self.points.is_empty() {
            return Ok(false);
        }
        tokio::fs::create_dir_all(folder).await?;
        let payload = serde_json::to_vec(self).map_err(std::io::Error::other)?;
        let path = folder.join(format!("{}.json", self.game_id));
        let temporary = path.with_extension("json.partial");
        tokio::fs::write(&temporary, payload).await?;
        tokio::fs::rename(temporary, path).await?;
        Ok(true)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn buffers_own_scores_and_deduplicates_only_visible_events()
    -> Result<(), Box<dyn std::error::Error>> {
        let raw = r#"{"Events":[{"EventID":5,"EventName":"DragonKill","EventTime":10,"KillerName":"not stored"},{"EventID":6,"EventName":"Unknown","EventTime":12}]}"#;
        let mut capture = Capture::new(42);
        for game_time in [14.0, 14.0, 18.0] {
            capture.record(Sample {
                point: Point {
                    game_time,
                    current_gold: 10.0,
                    scores: Scores {
                        creep_score: 2,
                        kills: 1,
                        deaths: 0,
                        assists: 0,
                    },
                },
                events: serde_json::from_str::<Events>(raw)?.events,
            });
        }
        assert_eq!(capture.points.len(), 2);
        assert_eq!(capture.events.len(), 1);
        let data = serde_json::to_string(&capture)?;
        assert!(data.contains("\"creepScore\":2"));
        assert!(!data.contains("not stored"));
        assert!(!data.contains("Unknown"));
        Ok(())
    }
}
