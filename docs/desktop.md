# Rifter Desktop

## Offline upload queue

`upload_queue.rs` exposes the persistent queue for completed replays. A job
contains the full Match-V5 game ID and local paths to the `.rofl` and the Live
Client Data JSON. One worker owns a journal; it saves changes by atomically
replacing the journal in the same directory. The journal contains no tokens.
Keep both files available until the upload completes.

`UploadTransport` must report success only after both files are accepted by
the API. If the app restarts after uploading either file but before saving the
result, repeating both requests is safe under the [storage contract](storage.md).
Retryable failures wait 5, 10, 20, 40, then 80 seconds; the sixth failed
attempt, or any permanent failure, ends the job. Attempts and deadlines
survive restart; terminal jobs also retain their deduplication entry.

The queue does not start background uploads on its own. Connecting it to an
opt-in desktop worker with an authenticated API transport is not part of this
module; replay capture remains local by default.

Rifter Desktop is a Windows and macOS companion for the web app. While it is
running, it discovers the locally running League client, records your own visible
match stats, and requests your replay after a confirmed match end. Captures stay
on this device. No live coaching, scouting, hidden information, replay upload,
or automated gameplay is provided.

## Run locally

Use the repository's pinned Node and pnpm. For the native app, install Rust
1.92 or newer (CI tests 1.100.0) and the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your OS:
Microsoft C++ build tools and WebView2 on Windows, or Xcode command-line tools
on macOS.

From the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter '@rifter/desktop^...' build
pnpm -C apps/desktop tauri dev
```

Use `pnpm -C apps/desktop start` for a browser preview on
`http://127.0.0.1:1420`. The preview shows that the native bridge is unavailable.
Linux supports this preview and platform-independent Rust tests, not the app
runtime. On Windows or macOS, `pnpm -C apps/desktop tauri build` builds a
native bundle locally after the shared packages have been built.

## Technical notes

- Angular reuses the shared Panel and generated CSS tokens. Only
  `DesktopBridge` imports the Tauri API; it exposes typed status results.
- `health_check` returns `{ status: "ok" }`; `app_info` returns `{ name, version }`.
  Neither accepts input or has side effects. Use the same version in the desktop
  package and crate manifests.
- `get_capture_status` reports the capture lifecycle, and `get_lcu_status` reports
  the current recognized gameflow phase and replay lifecycle. Neither takes
  arguments or returns credentials, captured stats, or local file paths.
  `seek_replay` accepts validated playback time, pause and speed values and
  forwards them to the fixed loopback replay endpoint for post-match review;
  it accepts no paths, URLs or shell input.
- The main window can invoke only these five commands. No filesystem or shell
  plugins, remote origins, or external scripts are enabled. The CSP allows local
  Tauri IPC and inline styles for Angular; only development allows the loopback
  dev-server WebSocket.
- Tauri v2 supplies the supported native webviews and IPC (MIT/Apache-2.0);
  Serde serializes command payloads (MIT/Apache-2.0). Versions are resolved in
  the Cargo and pnpm lockfiles.
- `pnpm verify:ci` builds and tests the browser UI. For Rust, run
  `cargo test --locked --manifest-path apps/desktop/src-tauri/Cargo.toml`.
  The workflow runs formatting, check, Clippy, and unit tests on Windows and
  macOS, including the native command registration and capability build.

## Replay seek

After a completed local replay is already open in the League client, the UI
bridge can seek it from a report moment. The Angular bridge accepts
milliseconds because report moments use milliseconds; the Tauri command posts
seconds plus pause and speed to `https://127.0.0.1:2999/replay/playback`.
Validation rejects non-finite, negative, overlong and extreme values before
any network call. The command does not start replays, automate input, expose
hidden information, or run while a live game is being coached.

## Local capture and replays

- `platform.rs` finds the lockfile relative to the running League client on
  Windows and macOS; `lcu.rs` validates the port and matches the lockfile PID to
  that process. The lockfile password stays in memory and is never logged.
- The only network destinations are the two loopback client services. The
  clients trust Riot's
  [League certificate authority](https://static.developer.riotgames.com/docs/lol/riotgames.pem)
  rather than system roots, with hostname checks relaxed only for these fixed
  loopback connections. HTTP redirects and proxies are disabled.
- `capture_runtime.rs` watches LCU gameflow over WebSocket and uses a periodic
  REST read to reconcile phase changes or reconnects. While `InProgress`,
  `live_capture.rs` performs read-only polling of Live Client Data on port 2999. It buffers only the active player's CS, current unspent gold, KDA, game
  timestamps and a fixed list of publicly visible events without player names.
- After observing `InProgress` followed by `WaitingForStats`, `PreEndOfGame` or
  `EndOfGame`, the monitor checks end-of-game stats for the same game and
  signed-in summoner. It saves a nonempty capture as `captures/<gameId>.json`
  in Tauri's app-local data directory. Without a confirmed end, nothing is
  written and no replay is requested.
- The desktop requests the verified game's replay once and uses the
  League-configured Replays directory. `replay_watcher.rs` requires an exact
  game-ID match, an LCU ready state, and a stable nonempty regular `.rofl`
  file on successive scans. A missing replay times out after two minutes;
  failed or unsupported downloads report failure.
- Reqwest and native-tls provide local HTTP and TLS; Tokio and Tokio Tungstenite
  run the bounded gameflow loop and WebSocket subscription. Sysinfo finds
  the installed client's executable without shelling out. These dependencies
  are resolved in the Cargo lockfile. Tests use fixtures without a live client.
