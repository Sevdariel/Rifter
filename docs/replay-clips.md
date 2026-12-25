# Replay fragments and the 2D player

Rifter uses full-tier replay fragments to let a player review a coaching moment
after a completed game. The feature is post-match only. It does not expose live
opponent information, control the game, or collect additional data while a game
is running.

## Data contract

`packages/analysis/src/parsed-replay.ts` owns the canonical parsed timeline
contract. A parsed replay contains ten participants, ordered one-second player
positions, ward lifetimes, and visible timeline events in milliseconds from
game start. The same zod contract validates uploaded parsed JSON on the API
and TypeScript types on the web.

A coaching fragment is never raw replay JSON. `sliceReplayClip` cuts the
canonical window `[t_start - 30 seconds, t_end + 10 seconds]`, clamped to the
replay bounds. It carries forward the latest known position of each participant
to the fragment start so the board is populated immediately, filters events to
the window, and includes wards active at any point in the window.

## API endpoints

All endpoints require the normal API identity header and verify that the
requested match belongs to that player.

- `PUT /replays/:gameId/parsed` stores validated parsed replay JSON as raw
  `application/octet-stream`, idempotently and separately from `.rofl` and Live
  Client Data capture files. The limit is 20 MB and `matchId` must equal the
  path game ID.
- `GET /replays/:gameId` now reports `{ rofl, json, parsed }` availability.
- `GET /clips/:gameId?tStart=<ms>&tEnd=<ms>` returns the sliced fragment for a
  report moment. Missing parsed data returns `CLIP_SOURCE_NOT_FOUND`; invalid
  stored data is rejected rather than rendered.

The API consumes already parsed data. `services/rofl-parser` still exposes only
metadata reading; decoding patch-specific gameplay packets into this contract
remains outside that crate's v1 scope and must be reassessed with fixtures,
licensing and Riot compliance before wiring automatic parsed uploads.

## Web playback

`@rifter/ui` exports `rif-replay-player`, a canvas component shared by web and
desktop. It renders positions on a 2D map, interpolates between one-second
samples, draws active wards, and marks the reviewed player. Controls support
mouse and keyboard: space or `K` toggles playback, arrow keys seek five
seconds, and the scrubber exposes the fragment time to assistive technology. A
collapsible text alternative lists visible events with relative timestamps.

The match report exposes **Show in game** for full-tier moments. Selecting it
loads the clip endpoint and renders the shared player. On basic-tier reports
the section stays disabled with an explanation because Match-V5 cannot provide
one-second positions or wards.

## Desktop replay seek

The desktop native command `seek_replay` accepts `time` in seconds, `paused`,
and `speed`; it validates bounded finite values and posts exactly
`{ time, paused, speed }` to the fixed loopback endpoint
`https://127.0.0.1:2999/replay/playback`. `DesktopBridge.seekReplay` converts
report milliseconds to seconds. The command never accepts a URL, arbitrary
path, shell command, credentials, or player identifiers. It controls only an
already-open local replay and is unavailable when the replay endpoint is not
running.
