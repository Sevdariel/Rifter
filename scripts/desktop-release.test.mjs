import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync, sign as ed25519Sign } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  assertEncodedPublicKey,
  assertMatchingProjectVersions,
  assertSemver,
  assertSignatureBindsVersion,
  assertSignatureVerifiesArtifact,
  buildUpdaterManifest,
  collectPlatformAssets,
  collectUnsignedPlatformAssets,
  verifyArtifactDigests,
  verifyReleaseSignatures,
  writeArtifactDigests,
  writeUpdaterPublicKey,
} from './desktop-release.mjs';

const repositoryRoot = fileURLToPath(new URL('../', import.meta.url));
const scriptPath = fileURLToPath(new URL('./desktop-release.mjs', import.meta.url));
const VERSION = '1.2.3';
const TAG = `desktop-v${VERSION}`;
const signingKeyPair = generateKeyPairSync('ed25519');
const KEY_ID = Buffer.from('0123456789abcdef', 'hex');
const publicKeyDer = signingKeyPair.publicKey.export({ format: 'der', type: 'spki' });
const publicKeyMaterial = Buffer.concat([Buffer.from('Ed'), KEY_ID, publicKeyDer.subarray(-32)]);
const keyNumber = [...KEY_ID]
  .reverse()
  .map((byte) => byte.toString(16).padStart(2, '0'))
  .join('')
  .toUpperCase();
const TAURI_PUBLIC_KEY_BOX = `untrusted comment: minisign public key: ${keyNumber}\n${publicKeyMaterial.toString('base64')}\n`;
const ENCODED_TAURI_PUBLIC_KEY = Buffer.from(TAURI_PUBLIC_KEY_BOX, 'utf8').toString('base64');

function encodedSignature(version, artifactPath) {
  const fileName = path.basename(artifactPath);
  const artifactDigest = createHash('blake2b512').update(fs.readFileSync(artifactPath)).digest();
  const signature = ed25519Sign(null, artifactDigest, signingKeyPair.privateKey);
  const trustedComment = `timestamp:1798219624\tfile:${fileName}\tversion:${version}`;
  const globalSignature = ed25519Sign(
    null,
    Buffer.concat([signature, Buffer.from(trustedComment, 'utf8')]),
    signingKeyPair.privateKey,
  );
  const signaturePayload = Buffer.concat([Buffer.from('ED'), KEY_ID, signature]).toString('base64');
  const decoded = [
    'untrusted comment: signature from tauri secret key',
    signaturePayload,
    `trusted comment: ${trustedComment}`,
    globalSignature.toString('base64'),
    '',
  ].join('\n');
  return Buffer.from(decoded, 'utf8').toString('base64');
}

function writeSignature(artifactPath, version) {
  writeFile(`${artifactPath}.sig`, encodedSignature(version, artifactPath));
}

function writeFile(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, content);
}

function writeWindowsBundle(root, version = VERSION) {
  const nsis = path.join(root, 'nsis', `Rifter_${version}_x64-setup.exe`);
  const msi = path.join(root, 'msi', `Rifter_${version}_x64_en-US.msi`);
  writeFile(nsis, 'signed nsis installer');
  writeFile(msi, 'signed msi installer');
  writeSignature(nsis, version);
  writeSignature(msi, version);
}

function writeMacosBundle(root, version = VERSION) {
  const archive = path.join(root, 'macos', 'Rifter.app.tar.gz');
  const dmg = path.join(root, 'dmg', `Rifter_${version}_universal.dmg`);
  writeFile(archive, 'signed macos archive');
  writeFile(dmg, 'macos installer');
  writeSignature(archive, version);
  writeSignature(dmg, version);
}

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rifter-desktop-release-'));
  const windows = path.join(root, 'windows');
  const macos = path.join(root, 'macos');
  writeWindowsBundle(windows);
  writeMacosBundle(macos);
  return { root, windows, macos };
}

test('desktop updater configuration is signed-only and least-privilege', () => {
  const tauriConfig = JSON.parse(
    fs.readFileSync(path.join(repositoryRoot, 'apps/desktop/src-tauri/tauri.conf.json'), 'utf8'),
  );
  const updater = tauriConfig.plugins.updater;
  assert.equal(tauriConfig.bundle.createUpdaterArtifacts, true);
  assert.deepEqual(updater.endpoints, ['https://github.com/Sevdariel/Rifter/releases/latest/download/latest.json']);
  assert.equal(updater.requireSignedVersion, true);
  assert.equal(updater.allowDowngrades, undefined);
  assert.equal(updater.dangerousInsecureTransportProtocol, undefined);
  assert.equal(updater.dangerousAcceptInvalidCerts, undefined);
  assert.equal(updater.dangerousAcceptInvalidHostnames, undefined);

  const capability = JSON.parse(
    fs.readFileSync(path.join(repositoryRoot, 'apps/desktop/src-tauri/capabilities/desktop-status.json'), 'utf8'),
  );
  assert.ok(capability.permissions.includes('allow-check-desktop-update'));
  assert.ok(capability.permissions.includes('allow-install-desktop-update'));
  assert.ok(!capability.permissions.some((permission) => permission.startsWith('updater:')));

  const buildRs = fs.readFileSync(path.join(repositoryRoot, 'apps/desktop/src-tauri/build.rs'), 'utf8');
  for (const permission of capability.permissions.filter((name) => name.startsWith('allow-'))) {
    const commandName = permission.slice('allow-'.length).replaceAll('-', '_');
    assert.ok(buildRs.includes(`"${commandName}"`), `${permission} must be backed by a command registered in build.rs`);
  }

  const cargoToml = fs.readFileSync(path.join(repositoryRoot, 'apps/desktop/src-tauri/Cargo.toml'), 'utf8');
  assert.match(cargoToml, /tauri-plugin-updater = \{ version = "=2\.14\.1"/);
});

test('release workflow isolates signing and verifies signed artifacts before publication', () => {
  const workflow = fs.readFileSync(path.join(repositoryRoot, '.github/workflows/desktop-release.yml'), 'utf8');
  assert.equal((workflow.match(/validate-public-key/g) ?? []).length, 1);
  assert.equal((workflow.match(/write-public-key/g) ?? []).length, 1);
  assert.equal((workflow.match(/--no-sign/g) ?? []).length, 2);
  assert.equal((workflow.match(/verify-signatures/g) ?? []).length, 2);
  assert.equal((workflow.match(/write-digests/g) ?? []).length, 1);
  assert.equal((workflow.match(/verify-digests/g) ?? []).length, 2);
  assert.equal((workflow.match(/TAURI_SIGNING_PRIVATE_KEY: \$\{\{ secrets\./g) ?? []).length, 1);
  assert.equal((workflow.match(/--clobber/g) ?? []).length, 0);
  assert.match(workflow, /environment: desktop-release-signing/);
  assert.doesNotMatch(workflow, /environment: desktop-release\n/);
  assert.match(workflow, /npm ci --prefix release-signer --ignore-scripts/);
  assert.match(workflow, /rustup default 1\.100\.0/);
  assert.match(workflow, /target\/universal-apple-darwin\/release\/bundle/);
  assert.match(workflow, /--target universal-apple-darwin/);
  assert.match(workflow, /refusing to re-sign it/);
  assert.match(workflow, /Refusing to mutate missing or published release/);

  const signerLock = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'release-signer/package-lock.json'), 'utf8'));
  assert.equal(signerLock.packages['node_modules/@tauri-apps/cli'].version, '2.13.1');
  assert.ok(signerLock.packages['node_modules/@tauri-apps/cli'].integrity);
  assert.ok(fs.existsSync(path.join(repositoryRoot, 'apps/desktop/src-tauri/updater.pub')));
});

test('validates the encoded updater public key format', () => {
  const encoded = ENCODED_TAURI_PUBLIC_KEY;
  assert.equal(assertEncodedPublicKey(encoded), undefined);
  assert.throws(() => assertEncodedPublicKey('not base64'), /canonical base64/);
  assert.throws(
    () => assertEncodedPublicKey(Buffer.from('untrusted comment: other').toString('base64')),
    /minisign public key/,
  );
});

test('writes only the validated updater public key into release configuration', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rifter-pubkey-config-'));
  const configPath = path.join(root, 'tauri.conf.json');
  const publicKeyPath = path.join(root, 'updater.pub');
  const encoded = ENCODED_TAURI_PUBLIC_KEY;
  writeFile(publicKeyPath, ` ${encoded} `);
  writeFile(configPath, JSON.stringify({ plugins: { updater: { pubkey: '', endpoints: ['https://example.com'] } } }));

  writeUpdaterPublicKey(publicKeyPath, configPath);

  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  assert.equal(config.plugins.updater.pubkey, encoded);
  writeFile(publicKeyPath, 'not base64');
  assert.throws(() => writeUpdaterPublicKey(publicKeyPath, configPath), /canonical base64/);

  writeFile(publicKeyPath, encoded);
  const cliConfigPath = path.join(root, 'cli-tauri.conf.json');
  writeFile(cliConfigPath, JSON.stringify({ plugins: { updater: { pubkey: '' } } }));
  const result = spawnSync(
    process.execPath,
    [scriptPath, 'write-public-key', '--config-path', cliConfigPath, '--public-key-path', publicKeyPath],
    { encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(fs.readFileSync(cliConfigPath, 'utf8')).plugins.updater.pubkey, encoded);
});

test('CLI accepts the hyphenated release workflow arguments', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rifter-release-cli-'));
  const bundle = path.join(root, 'bundle');
  const output = path.join(root, 'out');
  writeFile(path.join(root, 'apps/desktop/package.json'), JSON.stringify({ version: VERSION }));
  writeFile(path.join(root, 'apps/desktop/src-tauri/Cargo.toml'), `[package]\nversion = "${VERSION}"\n`);
  writeWindowsBundle(bundle);

  const result = spawnSync(
    process.execPath,
    [
      scriptPath,
      'collect',
      '--platform',
      'windows',
      '--bundle-dir',
      bundle,
      '--output-dir',
      output,
      '--version',
      VERSION,
      '--repository-root',
      root,
    ],
    { encoding: 'utf8' },
  );

  assert.equal(result.status, 0, result.stderr);
  assert.ok(fs.existsSync(path.join(output, `Rifter_${VERSION}_x64-setup.exe`)));
});

test('rejects malformed semantic versions', () => {
  assert.equal(assertSemver('1.2.3'), undefined);
  assert.throws(() => assertSemver('1.2'), /Invalid semver/);
  assert.throws(() => assertSemver('1.2.3;rm -rf'), /Invalid semver/);
});

test('rejects project version mismatch before release publication', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rifter-version-check-'));
  writeFile(path.join(root, 'apps/desktop/package.json'), JSON.stringify({ version: '1.2.3' }));
  writeFile(path.join(root, 'apps/desktop/src-tauri/Cargo.toml'), '[package]\nversion = "1.2.2"\n');

  assert.throws(() => assertMatchingProjectVersions('1.2.3', root), /Version mismatch/);
});

test('validates that signatures carry the exact signed version', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rifter-signature-version-'));
  const artifact = path.join(root, 'artifact');
  writeFile(artifact, 'payload');
  assert.equal(assertSignatureBindsVersion(encodedSignature(VERSION, artifact), VERSION, 'artifact'), undefined);
  assert.throws(
    () => assertSignatureBindsVersion(encodedSignature('1.2.2', artifact), VERSION, 'artifact'),
    /bound to 1\.2\.2/,
  );
  assert.throws(() => assertSignatureBindsVersion('not base64', VERSION, 'artifact'), /canonical base64/);
});

test('collects only signed platform release assets', () => {
  const { windows } = fixture();
  const output = path.join(windows, '..', 'collected-windows');
  const copied = collectPlatformAssets({
    platform: 'windows',
    bundleDir: windows,
    outputDir: output,
    version: VERSION,
  });

  assert.deepEqual(
    copied.map((asset) => asset.fileName).sort(),
    [
      `Rifter_${VERSION}_x64-setup.exe`,
      `Rifter_${VERSION}_x64-setup.exe.sig`,
      `Rifter_${VERSION}_x64_en-US.msi`,
      `Rifter_${VERSION}_x64_en-US.msi.sig`,
    ].sort(),
  );
});

test('verifies the upstream minisign Ed25519 test vector', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rifter-minisign-vector-'));
  const artifact = path.join(root, 'test');
  writeFile(artifact, 'test');
  const publicKeyBox =
    'untrusted comment: minisign public key E7620F1842B4E81F\nRWQf6LRCGA9i53mlYecO4IzT51TGPpvWucNSCh1CBM0QTaLn73Y7GFO3\n';
  const signatureBox = [
    'untrusted comment: signature from minisign secret key',
    'RUQf6LRCGA9i559r3g7V1qNyJDApGip8MfqcadIgT9CuhV3EMhHoN1mGTkUidF/z7SrlQgXdy8ofjb7bNJJylDOocrCo8KLzZwo=',
    'trusted comment: timestamp:1556193335\tfile:test',
    'y/rUw2y8/hOUYjZU71eHp/Wo1KZ40fGy2VJEDl34XMJM+TX48Ss/17u3IvIfbVR1FkZZSNCisQbuQY+bHwhEBg==',
    '',
  ].join('\n');

  assert.equal(
    assertSignatureVerifiesArtifact(
      Buffer.from(publicKeyBox, 'utf8').toString('base64'),
      Buffer.from(signatureBox, 'utf8').toString('base64'),
      artifact,
    ),
    undefined,
  );
});

test('collects unsigned platform assets only when no signatures exist', () => {
  const { root, windows } = fixture();
  for (const file of ['nsis', 'msi'].flatMap((directory) =>
    fs
      .readdirSync(path.join(windows, directory))
      .filter((name) => name.endsWith('.sig'))
      .map((name) => path.join(windows, directory, name)),
  )) {
    fs.rmSync(file);
  }

  const output = path.join(root, 'unsigned-windows');
  const copied = collectUnsignedPlatformAssets({
    platform: 'windows',
    bundleDir: windows,
    outputDir: output,
    version: VERSION,
  });
  assert.deepEqual(
    copied.map((asset) => asset.fileName).sort(),
    [`Rifter_${VERSION}_x64-setup.exe`, `Rifter_${VERSION}_x64_en-US.msi`].sort(),
  );
});

test('writes and verifies exact unsigned artifact digests', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rifter-release-digests-'));
  const artifact = path.join(root, 'Rifter_1.2.3_x64-setup.exe');
  writeFile(artifact, 'unsigned installer');

  const writeResult = spawnSync(process.execPath, [scriptPath, 'write-digests', '--directory', root], {
    encoding: 'utf8',
  });
  assert.equal(writeResult.status, 0, writeResult.stderr);
  assert.ok(fs.existsSync(path.join(root, 'SHA256SUMS')));
  assert.deepEqual(verifyArtifactDigests({ directory: root }), ['Rifter_1.2.3_x64-setup.exe']);
  assert.equal(path.basename(writeArtifactDigests({ directory: root })), 'SHA256SUMS');

  fs.appendFileSync(artifact, 'tampered');
  assert.throws(() => verifyArtifactDigests({ directory: root }), /digest mismatch/);
});

test('cryptographically verifies updater artifacts against the reviewed public key', () => {
  const { root, windows, macos } = fixture();
  const publicKeyPath = path.join(root, 'updater.pub');
  writeFile(publicKeyPath, ENCODED_TAURI_PUBLIC_KEY);

  const verified = verifyReleaseSignatures({ version: VERSION, windowsDir: windows, macosDir: macos, publicKeyPath });
  assert.equal(verified.length, 4);

  const nsis = path.join(windows, 'nsis', `Rifter_${VERSION}_x64-setup.exe`);
  fs.appendFileSync(nsis, 'tampered');
  assert.throws(
    () => verifyReleaseSignatures({ version: VERSION, windowsDir: windows, macosDir: macos, publicKeyPath }),
    /does not verify the artifact bytes/,
  );
});

test('builds exact-target updater manifest from actual signed artifacts', () => {
  const { root, windows, macos } = fixture();
  const output = path.join(root, 'release');
  const result = buildUpdaterManifest({
    version: VERSION,
    tag: TAG,
    windowsDir: windows,
    macosDir: macos,
    outputDir: output,
    notes: 'Security fixes',
    now: new Date('2026-12-25T12:00:00.000Z'),
  });

  assert.deepEqual(Object.keys(result.manifest.platforms), [
    'windows-x86_64-nsis',
    'windows-x86_64-msi',
    'darwin-aarch64-app',
    'darwin-x86_64-app',
  ]);
  assert.equal(result.manifest.version, VERSION);
  assert.equal(result.manifest.notes, 'Security fixes');
  assert.equal(result.manifest.pub_date, '2026-12-25T12:00:00.000Z');
  assert.equal(
    result.manifest.platforms['windows-x86_64-nsis'].url,
    `https://github.com/Sevdariel/Rifter/releases/download/${TAG}/Rifter_${VERSION}_x64-setup.exe`,
  );
  assert.equal(result.manifest.platforms['darwin-aarch64-app'].url, result.manifest.platforms['darwin-x86_64-app'].url);
  assert.ok(fs.existsSync(path.join(output, 'latest.json')));
  assert.ok(fs.existsSync(path.join(output, 'Rifter.app.tar.gz')));
  assert.ok(fs.existsSync(path.join(output, `Rifter_${VERSION}_universal.dmg`)));
});

test('manifest generation fails closed for a wrong tag or unsigned artifact', () => {
  const { root, windows, macos } = fixture();
  assert.throws(
    () =>
      buildUpdaterManifest({
        version: VERSION,
        tag: 'v1.2.3',
        windowsDir: windows,
        macosDir: macos,
        outputDir: path.join(root, 'bad-tag'),
      }),
    /desktop-v1\.2\.3/,
  );

  fs.rmSync(`${path.join(windows, 'nsis', `Rifter_${VERSION}_x64-setup.exe`)}.sig`);
  assert.throws(
    () =>
      buildUpdaterManifest({
        version: VERSION,
        tag: TAG,
        windowsDir: windows,
        macosDir: macos,
        outputDir: path.join(root, 'missing-signature'),
      }),
    /Missing updater signature/,
  );
});
