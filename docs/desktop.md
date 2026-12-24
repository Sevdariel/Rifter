# Rifter Desktop

Rifter Desktop is a Windows and macOS companion for the web app. The scaffold
reports whether its native runtime is reachable and shows the application
version. It does not connect to League, capture data, or upload replays.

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
- The main window can invoke only these two commands. No filesystem or shell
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
