# Secure desktop updates

Rifter Desktop uses Tauri's official updater plugin rather than custom signature or installer logic. The design goal is that a tampered update server response, release asset, or content delivery path cannot make the client install an unauthorized build.

## Distribution model

Updates use a static JSON manifest attached to the GitHub release for the desktop app:

```text
https://github.com/Sevdariel/Rifter/releases/latest/download/latest.json
```

A dynamic update server is not required for the current single-channel product. GitHub Releases already provides HTTPS, immutable release URLs, operator review through draft releases, and a simple rollback/audit trail. The backend API remains independent of desktop release distribution.

The manifest contains platform-specific artifact URLs and inline minisign signatures. URLs in the manifest point at the exact release tag, not at a mutable branch or moving artifact location.

## Client trust rules

- The update endpoint is compiled into the desktop app; webview code cannot choose an endpoint.
- Update metadata and artifacts use HTTPS only. `dangerousInsecureTransportProtocol`, invalid certificates, and invalid hostnames are never enabled. Artifact URLs must stay inside the matching `github.com/Sevdariel/Rifter/releases/download/desktop-v<version>/` release tag before an update is even kept as pending.
- Artifact URLs must exactly match the expected file for the running bundle family: NSIS accepts only `Rifter_<version>_x64-setup.exe`, MSI accepts only `Rifter_<version>_x64_en-US.msi`, and macOS accepts only `Rifter.app.tar.gz`.
- After download and before installation, artifact magic bytes must match that same installer family. A validly signed NSIS executable therefore cannot be substituted into the MSI update path.
- The updater public key is committed as the reviewed trust root in `apps/desktop/src-tauri/updater.pub` and compiled into the native client. It is not read from user-controlled runtime environment, GitHub variables, or webview input.
- The private signing key exists only in the `desktop-release-signing` GitHub environment as `TAURI_SIGNING_PRIVATE_KEY` and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; it is never committed, logged, exposed to the webview, or present in build jobs.
- Local development builds normally have an empty `updater.pub`; update checks fail closed as `notConfigured` instead of trusting a placeholder key.
- `requireSignedVersion` is enabled. This binds the minisign trusted comment to the announced app version and prevents a tampered manifest from pairing a newer version number with an older validly signed artifact.
- Downgrades remain disabled. A bad release is fixed by publishing a newer fixed version, not by downgrading clients.
- The plugin's JavaScript commands are not granted to the webview. The app exposes only narrow custom commands that take no endpoint, key, proxy, certificate, or version-overriding input.
- Update checks may run automatically, but download/install requires a user action. Artifact downloads are bounded to 256 MiB and abort when the announced or actual byte count exceeds that cap. Unverified artifacts are rejected before installation; Windows installation is delegated to the verified installer, while macOS installation errors surface as a failed update without running unverified code.

## Release artifacts

Windows x86_64 releases publish NSIS and MSI installers plus their `.sig` files. In Tauri v2 the signed installer itself is the updater payload: `windows-x86_64-nsis` points to the signed `.exe` and `windows-x86_64-msi` points to the signed `.msi`. The manifest intentionally has no generic `windows-x86_64` fallback, because that could pair one installer type with the other installer type's payload.

macOS releases are universal `universal-apple-darwin` builds. The same `.app.tar.gz` updater artifact serves both exact keys, `darwin-aarch64-app` and `darwin-x86_64-app`. DMG artifacts are uploaded for manual installation but are not updater payloads.

Linux is not a product target because League of Legends does not run there.

## Workflow trust boundary

The release workflow is manual (`workflow_dispatch`) and creates a draft release. A human operator inspects the draft and publishes it. The workflow separates build and signing trust:

1. validates that the requested semver version matches the desktop package and crate versions;
2. validates the committed public key in `updater.pub` and writes it into the temporary CI checkout so Tauri packaging and the native client use the same reviewed trust root;
3. builds unsigned Windows and macOS artifacts with `--no-sign`; no signing secret is present in dependency installation, npm scripts, Cargo build scripts, or compilation;
4. records SHA-256 digests of the exact unsigned artifacts before they leave the build job;
5. reserves `desktop-v<version>` as an empty draft release before signing, making the version unavailable for a second signing run;
6. downloads only those unsigned artifacts into a clean Ubuntu signing job using the `desktop-release-signing` environment and verifies every recorded digest before signing;
7. installs the pinned minimal `@tauri-apps/cli` signer from `release-signer/package-lock.json` with npm scripts disabled, signs the artifacts with `--app-version`, and never prints the private key;
8. cryptographically verifies every signature against the committed public key, including artifact bytes, key ID, exact file name, and signed version;
9. generates `latest.json` from the actual artifact/signature pairs, verifies signatures again, and uploads assets to the reserved draft without `--clobber`.

One version gets one signing run. The workflow does not repair or replace assets in an existing draft, and changing a published release is forbidden. If signing or upload fails after reservation, do not rerun the same version; inspect the failure and release the next patch version instead.

## Publishing a release

1. Land a normal PR that sets the same new semver in `apps/desktop/package.json` and `apps/desktop/src-tauri/Cargo.toml`; do not use `0.0.0` for a distributed release.
2. Configure the `desktop-release-signing` GitHub environment before the first run. It should contain `TAURI_SIGNING_PRIVATE_KEY` and, when needed, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` as environment secrets. Add required reviewers or branch restrictions to that environment; it is the approval boundary for use of the signing key.
3. Run the manual `Desktop release` workflow with that exact version and short release notes.
4. Inspect the generated draft release `desktop-v<version>`: artifact names, sizes, `latest.json`, platform keys, HTTPS URLs, and inline signatures.
5. Publish the draft manually only after inspection. Installed clients poll `releases/latest/download/latest.json`; until publication they cannot see the draft.
6. If a release is bad, publish a newer fixed version. Do not overwrite or re-sign assets under a published tag.

## Key operations

First-time setup is operator-only:

1. Generate the key with the pinned Tauri CLI, preferably with a password: `cd apps/desktop && pnpm tauri signer generate -w rifter-updater.key`.
2. Store the exact content of `rifter-updater.key` in the `desktop-release-signing` environment secret `TAURI_SIGNING_PRIVATE_KEY`; store its password in `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` when one was set. Do not store the private key in repository-level secrets.
3. Copy the exact single-line content of the generated `rifter-updater.key.pub` into `apps/desktop/src-tauri/updater.pub` and land it through a reviewed PR. Do not decode it: Tauri expects the base64-encoded public-key box produced by the CLI.
4. Delete local copies of the private key after verifying the secret.

The public key is not sensitive. Committing it is intentional: the client trust root is reviewable, immutable outside the normal PR process, and identical to the key used by release signature verification.

### Rotation

Because installed clients trust the compiled-in public key, a new signing key does not automatically work for old clients. Planned rotation requires a transition release signed by the old key and built with the new public key. The automated pipeline intentionally supports only matching public/private keys; do not improvise rotation by editing secrets or bypassing verification. A rotation needs a separately reviewed pipeline change that models the old and new trust roots explicitly.

If the private key is compromised before such a transition, remove affected release assets, rotate the key immediately, and distribute a manually installed replacement build through a trusted channel. Users who cannot verify that replacement out-of-band may need a clean reinstall. This is inherent to client-side update trust roots and must be documented in incident response.

## Non-goals and residual risks

- Tauri update signatures are not operating-system code signing. Windows SmartScreen and Apple notarization remain separate distribution hardening work.
- GitHub release access controls protect the publication channel, but clients do not rely on GitHub alone: unauthorized artifact replacement fails signature verification.
- The first installed version must come from a trusted source. Secure updates cannot bootstrap trust into an installer that was already tampered with before installation.
- The manifest itself is not signed as a whole; security comes from HTTPS plus per-artifact minisign signatures bound to the announced version. This is Tauri's supported static-manifest model.
- The updater plugin downloads artifact bytes into memory before installation. Artifact bytes are capped at 256 MiB and never reach installation before signature verification, but the plugin does not expose a comparable cap for the initial manifest JSON parse. A hostile release channel can therefore still attempt a memory/availability attack with a very large manifest; release assets must remain operator-reviewed.
- Build provenance is not fully reproducible yet. Isolating the private key prevents its theft by build dependencies, but operator review of the workflow run and draft release remains necessary.
