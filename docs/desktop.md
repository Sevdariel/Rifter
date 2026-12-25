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

The native runtime connects the queue to an opt-in API worker. In the desktop
settings the user enters the API base URL and machine credential; the URL must
be HTTPS, except loopback HTTP for local development. The credential is written
only to the OS keychain (Windows Credential Manager or macOS Keychain), is never
written to the settings file or upload journal, and is read back into memory only
when the worker needs it. Saving valid credentials enables automatic sync; the
separate sync switch can disable it later without deleting the credential.
Automatic recording is enabled by default, while sync remains off until explicit
credential configuration. Both switches are persisted and are respected by the
running worker without an app restart.

When a stable `.rofl` is ready and sync is enabled, the worker derives the full
Match-V5 ID from the replay filename, syncs that match if needed, and uploads
the `.rofl` plus the matching Live Client Data JSON. The API's
conditional-create contract makes retries after a crash idempotent. Disabling
recording discards the unsaved in-progress buffer; disabling sync pauses pending
uploads without deleting their journal entries.

This machine-credential transport is a development/self-hosted opt-in. It is not
the end-user production authentication model: a distributed desktop app must not
use one shared machine token across users. Production desktop sign-in still needs
a per-user device authorization flow issuing user-scoped tokens; those tokens can
use the same OS-keychain storage path. Without configured credentials, replay
capture remains local by default.

Rifter Desktop is a Windows and macOS companion for the web app. While it is
running, it discovers the locally running League client, records your own visible
match stats, and requests your replay after a confirmed match end. Captures stay
on this device unless the authenticated upload worker described above is enabled.
No live coaching, scouting, hidden information, or automated gameplay is provided.

## Secure application updates

Release builds use the official Tauri updater and the static GitHub Releases manifest
documented in [desktop-updates.md](desktop-updates.md). The app checks the compiled-in
HTTPS endpoint at startup but downloads and installs only after the user chooses
**Install update**. Update checks return `notConfigured` in local builds because
the committed `updater.pub` is empty until release signing is provisioned; no
placeholder trust root is used.

The webview can invoke only `check_desktop_update` and `install_desktop_update`.
Those commands expose no endpoint, signing key, proxy, certificate, target, or
installer arguments. Artifact signatures and signed-version binding are verified
by the native updater before installation; downgrades and insecure transport stay
disabled. Progress events carry only byte counts.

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
- The main window can invoke only the registered status, replay-seek, settings,
  and narrow update commands. Settings commands accept typed booleans, one validated API
  base URL, and one credential for keychain storage; update commands accept no
  endpoint, key, proxy, certificate, path, shell input, or filesystem scopes.
  No filesystem or shell plugins,
  remote origins, or external scripts are enabled. The CSP allows local Tauri
  IPC and inline styles for Angular; only development allows the loopback
  dev-server WebSocket.
- Tauri v2 supplies the supported native webviews, IPC, and official updater
  plugin (MIT/Apache-2.0); Serde serializes command payloads (MIT/Apache-2.0). Versions are resolved in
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
- Game-client capture uses only the two loopback client services. Those
  clients trust Riot's
  [League certificate authority](https://static.developer.riotgames.com/docs/lol/riotgames.pem)
  rather than system roots, with hostname checks relaxed only for these fixed
  loopback connections. HTTP redirects and proxies are disabled. The separate
  opt-in API upload client uses normal platform TLS, accepts HTTPS for remote
  APIs or loopback HTTP for development, disables redirects, and sends only the
  configured machine token, match ID, and replay files to the configured API.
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
  the installed client's executable without shelling out. Keyring 3.6.3
  (MIT/Apache-2.0, published before adoption) is the narrow cross-platform
  abstraction over Windows Credential Manager and macOS Keychain used only for
  the API token. These dependencies are resolved in the Cargo lockfile. Tests
  use fixtures without a live client.
