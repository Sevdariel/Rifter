use serde::Serialize;

const MAX_REPLAY_SECONDS: f64 = 3.0 * 60.0 * 60.0;
const MAX_SPEED: f64 = 16.0;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(crate) struct Playback {
    pub(crate) time: f64,
    pub(crate) paused: bool,
    pub(crate) speed: f64,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum PlaybackError {
    InvalidInput,
    #[cfg(any(target_os = "windows", target_os = "macos"))]
    ReplayUnavailable,
}

pub(crate) fn validate(time: f64, paused: bool, speed: f64) -> Result<Playback, PlaybackError> {
    if !time.is_finite() || !(0.0..=MAX_REPLAY_SECONDS).contains(&time) {
        return Err(PlaybackError::InvalidInput);
    }
    if !speed.is_finite() || speed <= 0.0 || speed > MAX_SPEED {
        return Err(PlaybackError::InvalidInput);
    }
    Ok(Playback {
        time,
        paused,
        speed,
    })
}

#[cfg(any(target_os = "windows", target_os = "macos"))]
pub(crate) async fn seek(playback: Playback) -> Result<(), PlaybackError> {
    use crate::riot_http;

    let client = riot_http::client().map_err(|_| PlaybackError::ReplayUnavailable)?;
    riot_http::send(client.post("https://127.0.0.1:2999/replay/playback").json(
        &serde_json::json!({
            "time": playback.time,
            "paused": playback.paused,
            "speed": playback.speed,
        }),
    ))
    .await
    .map_err(|_| PlaybackError::ReplayUnavailable)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_time_and_speed_bounds() {
        assert_eq!(
            validate(90.5, true, 1.0),
            Ok(Playback {
                time: 90.5,
                paused: true,
                speed: 1.0
            })
        );
        for (time, speed) in [
            (-0.1, 1.0),
            (f64::NAN, 1.0),
            (10_801.0, 1.0),
            (10.0, 0.0),
            (10.0, -1.0),
            (10.0, f64::INFINITY),
            (10.0, 16.1),
        ] {
            assert_eq!(
                validate(time, false, speed),
                Err(PlaybackError::InvalidInput)
            );
        }
    }
}
