import { createHash, createPublicKey, verify as ed25519Verify } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

export const DESKTOP_REPOSITORY = 'Sevdariel/Rifter';

export class ReleaseInputError extends Error {}

export function assertSemver(version) {
  if (
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/.test(
      version,
    )
  ) {
    throw new ReleaseInputError(`Invalid semver version: ${version}`);
  }
}

export function assertReleaseTag(tag, version) {
  const expected = `desktop-v${version}`;
  if (tag !== expected) {
    throw new ReleaseInputError(`Release tag must be ${expected}, got ${tag}`);
  }
}

export function assertMatchingProjectVersions(version, repositoryRoot) {
  const packageJson = JSON.parse(fs.readFileSync(path.join(repositoryRoot, 'apps/desktop/package.json'), 'utf8'));
  const cargoToml = fs.readFileSync(path.join(repositoryRoot, 'apps/desktop/src-tauri/Cargo.toml'), 'utf8');
  const crateVersion = cargoToml.match(/^version = "([^"]+)"$/m)?.[1];
  if (packageJson.version !== version || crateVersion !== version) {
    throw new ReleaseInputError(
      `Version mismatch: requested ${version}, package.json ${packageJson.version}, Cargo.toml ${crateVersion}`,
    );
  }
}

function listFiles(root) {
  if (!fs.existsSync(root)) {
    throw new ReleaseInputError(`Artifact directory does not exist: ${root}`);
  }
  const entries = fs.readdirSync(root, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const entryPath = path.join(root, entry.name);
    if (entry.isDirectory()) {
      return listFiles(entryPath);
    }
    return entry.isFile() ? [entryPath] : [];
  });
}

function exactlyOne(files, predicate, description) {
  const matches = files.filter(predicate);
  if (matches.length !== 1) {
    throw new ReleaseInputError(`Expected exactly one ${description}, found ${matches.length}`);
  }
  return matches[0];
}

function signatureFor(files, artifactPath) {
  const signaturePath = `${artifactPath}.sig`;
  if (!files.includes(signaturePath)) {
    throw new ReleaseInputError(`Missing updater signature: ${path.basename(signaturePath)}`);
  }
  return signaturePath;
}

function copyAsset(sourcePath, outputDir) {
  const fileName = path.basename(sourcePath);
  const targetPath = path.join(outputDir, fileName);
  if (fs.existsSync(targetPath)) {
    throw new ReleaseInputError(`Duplicate release asset name: ${fileName}`);
  }
  fs.copyFileSync(sourcePath, targetPath);
  return { fileName, sourcePath, targetPath };
}

function prepareOutputDir(outputDir) {
  fs.mkdirSync(outputDir, { recursive: true });
  if (fs.readdirSync(outputDir).length !== 0) {
    throw new ReleaseInputError(`Output directory must be empty: ${outputDir}`);
  }
}

export function decodeUpdaterPublicKey(encodedPublicKey) {
  const encoded = encodedPublicKey?.trim() ?? '';
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
    throw new ReleaseInputError('Updater public key is not canonical base64');
  }
  const decoded = Buffer.from(encoded, 'base64').toString('utf8');
  if (Buffer.from(decoded, 'utf8').toString('base64') !== encoded) {
    throw new ReleaseInputError('Updater public key is not canonical base64');
  }
  const lines = decoded.trimEnd().split('\n');
  if (lines.length !== 2 || !lines[0].startsWith('untrusted comment: minisign public key')) {
    throw new ReleaseInputError('Updater public key is not a Tauri minisign public key');
  }
  const keyMaterial = lines[1].trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(keyMaterial) || keyMaterial.length % 4 !== 0) {
    throw new ReleaseInputError('Updater public key material is not canonical base64');
  }
  const keyBytes = Buffer.from(keyMaterial, 'base64');
  if (
    Buffer.from(keyBytes).toString('base64') !== keyMaterial ||
    keyBytes.length !== 42 ||
    keyBytes.subarray(0, 2).toString('utf8') !== 'Ed'
  ) {
    throw new ReleaseInputError('Updater public key material is not an Ed25519 minisign key');
  }
  return {
    encoded,
    keyId: keyBytes.subarray(2, 10),
    key: keyBytes.subarray(10, 42),
  };
}

export function assertEncodedPublicKey(encodedPublicKey) {
  decodeUpdaterPublicKey(encodedPublicKey);
}

export function readUpdaterPublicKey(publicKeyPath) {
  const encoded = fs.readFileSync(publicKeyPath, 'utf8').trim();
  assertEncodedPublicKey(encoded);
  return encoded;
}

export function writeUpdaterPublicKey(publicKeyPath, configPath) {
  const encoded = readUpdaterPublicKey(publicKeyPath);
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  if (!config.plugins?.updater || typeof config.plugins.updater !== 'object') {
    throw new ReleaseInputError('Tauri updater plugin configuration is missing');
  }
  config.plugins.updater.pubkey = encoded;
  fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
}

function decodeCanonicalBase64(value, description) {
  const encoded = value.trim();
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) {
    throw new ReleaseInputError(`${description} is not canonical base64`);
  }
  const decoded = Buffer.from(encoded, 'base64');
  if (decoded.toString('base64') !== encoded) {
    throw new ReleaseInputError(`${description} is not canonical base64`);
  }
  return decoded;
}

export function decodeMinisignSignature(encodedSignature, artifactName) {
  const decoded = decodeCanonicalBase64(encodedSignature, `Signature for ${artifactName}`).toString('utf8');
  if (Buffer.from(decoded, 'utf8').toString('base64') !== encodedSignature.trim()) {
    throw new ReleaseInputError(`Signature for ${artifactName} is not canonical base64`);
  }
  const lines = decoded.trimEnd().split('\n');
  if (lines.length !== 4 || !lines[0].startsWith('untrusted comment: signature')) {
    throw new ReleaseInputError(`Signature for ${artifactName} is not a Tauri minisign signature`);
  }
  if (!lines[2].startsWith('trusted comment: ')) {
    throw new ReleaseInputError(`Signature for ${artifactName} is missing a trusted comment`);
  }
  const signatureBytes = decodeCanonicalBase64(lines[1], `Signature payload for ${artifactName}`);
  if (signatureBytes.length !== 74 || !['ED', 'Ed'].includes(signatureBytes.subarray(0, 2).toString('utf8'))) {
    throw new ReleaseInputError(`Signature for ${artifactName} is not an Ed25519 minisign signature`);
  }
  const globalSignature = decodeCanonicalBase64(lines[3], `Global signature for ${artifactName}`);
  if (globalSignature.length !== 64) {
    throw new ReleaseInputError(`Global signature for ${artifactName} has an invalid length`);
  }
  return {
    algorithm: signatureBytes.subarray(0, 2).toString('utf8'),
    keyId: signatureBytes.subarray(2, 10),
    signature: signatureBytes.subarray(10, 74),
    trustedComment: lines[2].slice('trusted comment: '.length),
    globalSignature,
  };
}

function trustedCommentField(trustedComment, fieldName) {
  return trustedComment
    .split('\t')
    .find((field) => field.startsWith(`${fieldName}:`))
    ?.slice(fieldName.length + 1);
}

export function assertSignatureBindsVersion(encodedSignature, version, artifactName) {
  const signature = decodeMinisignSignature(encodedSignature, artifactName);
  const signedVersion = trustedCommentField(signature.trustedComment, 'version');
  if (signedVersion !== version) {
    throw new ReleaseInputError(
      `Signature for ${artifactName} is bound to ${signedVersion ?? 'no version'}, not ${version}`,
    );
  }
}

export function assertSignatureVerifiesArtifact(encodedPublicKey, encodedSignature, artifactPath) {
  const artifactName = path.basename(artifactPath);
  const publicKey = decodeUpdaterPublicKey(encodedPublicKey);
  const signature = decodeMinisignSignature(encodedSignature, artifactName);
  if (signature.algorithm !== 'ED') {
    throw new ReleaseInputError(`Signature for ${artifactName} is not a pre-hashed Tauri signature`);
  }
  if (!signature.keyId.equals(publicKey.keyId)) {
    throw new ReleaseInputError(`Signature for ${artifactName} uses a different updater key`);
  }
  const signedFileName = trustedCommentField(signature.trustedComment, 'file');
  if (signedFileName !== artifactName) {
    throw new ReleaseInputError(`Signature for ${artifactName} is bound to file ${signedFileName ?? '(none)'}`);
  }

  const spkiPrefix = Buffer.from('302a300506032b6570032100', 'hex');
  const keyObject = createPublicKey({
    key: Buffer.concat([spkiPrefix, publicKey.key]),
    format: 'der',
    type: 'spki',
  });
  const artifactDigest = createHash('blake2b512').update(fs.readFileSync(artifactPath)).digest();
  if (!ed25519Verify(null, artifactDigest, keyObject, signature.signature)) {
    throw new ReleaseInputError(`Signature for ${artifactName} does not verify the artifact bytes`);
  }
  const globalPayload = Buffer.concat([signature.signature, Buffer.from(signature.trustedComment, 'utf8')]);
  if (!ed25519Verify(null, globalPayload, keyObject, signature.globalSignature)) {
    throw new ReleaseInputError(`Signature for ${artifactName} does not verify its trusted comment`);
  }
}

function validateSignatureFile(signaturePath, version) {
  assertSignatureBindsVersion(fs.readFileSync(signaturePath, 'utf8'), version, path.basename(signaturePath, '.sig'));
}

function collectWindowsAssets(files, version) {
  const nsis = exactlyOne(files, (file) => file.endsWith(`_${version}_x64-setup.exe`), 'x86_64 NSIS installer');
  const msi = exactlyOne(
    files,
    (file) => file.includes(`_${version}_x64_`) && file.endsWith('.msi'),
    'x86_64 MSI installer',
  );
  const nsisSignature = signatureFor(files, nsis);
  const msiSignature = signatureFor(files, msi);
  for (const signature of [nsisSignature, msiSignature]) {
    validateSignatureFile(signature, version);
  }
  return { nsis, nsisSignature, msi, msiSignature };
}

function collectMacosAssets(files, version) {
  const appArchive = exactlyOne(files, (file) => file.endsWith('.app.tar.gz'), 'macOS updater archive');
  const dmg = exactlyOne(
    files,
    (file) => file.includes(`_${version}_`) && file.endsWith('.dmg'),
    'macOS DMG installer',
  );
  const appArchiveSignature = signatureFor(files, appArchive);
  validateSignatureFile(appArchiveSignature, version);
  const assets = { appArchive, appArchiveSignature, dmg };
  const dmgSignature = `${dmg}.sig`;
  if (files.includes(dmgSignature)) {
    assets.dmgSignature = dmgSignature;
  }
  return assets;
}

function collectUnsignedWindowsAssets(files, version) {
  const nsis = exactlyOne(files, (file) => file.endsWith(`_${version}_x64-setup.exe`), 'x86_64 NSIS installer');
  const msi = exactlyOne(
    files,
    (file) => file.includes(`_${version}_x64_`) && file.endsWith('.msi'),
    'x86_64 MSI installer',
  );
  return { nsis, msi };
}

function collectUnsignedMacosAssets(files, version) {
  const appArchive = exactlyOne(files, (file) => file.endsWith('.app.tar.gz'), 'macOS updater archive');
  const dmg = exactlyOne(
    files,
    (file) => file.includes(`_${version}_`) && file.endsWith('.dmg'),
    'macOS DMG installer',
  );
  return { appArchive, dmg };
}

export function collectUnsignedPlatformAssets({ platform, bundleDir, outputDir, version }) {
  assertSemver(version);
  prepareOutputDir(outputDir);
  const files = listFiles(bundleDir);
  if (files.some((file) => file.endsWith('.sig'))) {
    throw new ReleaseInputError('Unsigned build artifacts must not contain updater signatures');
  }
  const collected =
    platform === 'windows'
      ? Object.values(collectUnsignedWindowsAssets(files, version))
      : platform === 'macos'
        ? Object.values(collectUnsignedMacosAssets(files, version))
        : (() => {
            throw new ReleaseInputError(`Unsupported platform: ${platform}`);
          })();
  return collected.map((artifact) => copyAsset(artifact, outputDir));
}

export function collectPlatformAssets({ platform, bundleDir, outputDir, version }) {
  assertSemver(version);
  prepareOutputDir(outputDir);
  const files = listFiles(bundleDir);
  const collected =
    platform === 'windows'
      ? Object.values(collectWindowsAssets(files, version))
      : platform === 'macos'
        ? Object.values(collectMacosAssets(files, version))
        : (() => {
            throw new ReleaseInputError(`Unsupported platform: ${platform}`);
          })();
  return collected.map((artifact) => copyAsset(artifact, outputDir));
}

const DIGESTS_FILE = 'SHA256SUMS';

function releaseFiles(directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== DIGESTS_FILE)
    .map((entry) => entry.name)
    .sort();
}

export function writeArtifactDigests({ directory }) {
  const files = releaseFiles(directory);
  if (files.length === 0) {
    throw new ReleaseInputError(`No release artifacts found in ${directory}`);
  }
  const lines = files.map((fileName) => {
    const digest = createHash('sha256')
      .update(fs.readFileSync(path.join(directory, fileName)))
      .digest('hex');
    return `${digest}  ${fileName}`;
  });
  const digestPath = path.join(directory, DIGESTS_FILE);
  fs.writeFileSync(digestPath, `${lines.join('\n')}\n`);
  return digestPath;
}

export function verifyArtifactDigests({ directory }) {
  const digestPath = path.join(directory, DIGESTS_FILE);
  if (!fs.existsSync(digestPath)) {
    throw new ReleaseInputError(`Missing artifact digest file in ${directory}`);
  }
  const lines = fs.readFileSync(digestPath, 'utf8').trim().split('\n').filter(Boolean);
  if (lines.length === 0) {
    throw new ReleaseInputError(`Artifact digest file in ${directory} is empty`);
  }
  const seen = new Set();
  for (const line of lines) {
    const match = /^([a-f0-9]{64})  ([^\\/]+)$/.exec(line);
    if (!match) {
      throw new ReleaseInputError(`Artifact digest file in ${directory} has a malformed entry`);
    }
    const [, expectedDigest, fileName] = match;
    if (seen.has(fileName)) {
      throw new ReleaseInputError(`Artifact digest file in ${directory} repeats ${fileName}`);
    }
    seen.add(fileName);
    const artifactPath = path.join(directory, fileName);
    if (!fs.existsSync(artifactPath)) {
      throw new ReleaseInputError(`Digest-listed artifact is missing: ${fileName}`);
    }
    const actualDigest = createHash('sha256').update(fs.readFileSync(artifactPath)).digest('hex');
    if (actualDigest !== expectedDigest) {
      throw new ReleaseInputError(`Artifact digest mismatch: ${fileName}`);
    }
  }
  return [...seen].sort();
}

export function verifyReleaseSignatures({ version, windowsDir, macosDir, publicKeyPath }) {
  assertSemver(version);
  const encodedPublicKey = readUpdaterPublicKey(publicKeyPath);
  const windows = readCollectedWindowsAssets(windowsDir, version);
  const macos = readCollectedMacosAssets(macosDir, version);
  const signedArtifacts = [
    [windows.nsis, windows.nsisSignature],
    [windows.msi, windows.msiSignature],
    [macos.appArchive, macos.appArchiveSignature],
    ...(macos.dmgSignature ? [[macos.dmg, macos.dmgSignature]] : []),
  ];
  for (const [artifactPath, signaturePath] of signedArtifacts) {
    assertSignatureVerifiesArtifact(encodedPublicKey, fs.readFileSync(signaturePath, 'utf8'), artifactPath);
  }
  return signedArtifacts.map(([artifactPath]) => artifactPath);
}

function readCollectedWindowsAssets(windowsDir, version) {
  const files = listFiles(windowsDir);
  return collectWindowsAssets(files, version);
}

function readCollectedMacosAssets(macosDir, version) {
  const files = listFiles(macosDir);
  return collectMacosAssets(files, version);
}

function releaseAssetUrl(tag, fileName) {
  return `https://github.com/${DESKTOP_REPOSITORY}/releases/download/${tag}/${encodeURIComponent(fileName)}`;
}

function manifestEntry(tag, artifactPath, signaturePath) {
  return {
    signature: fs.readFileSync(signaturePath, 'utf8').trim(),
    url: releaseAssetUrl(tag, path.basename(artifactPath)),
  };
}

export function buildUpdaterManifest({ version, tag, windowsDir, macosDir, outputDir, notes, now = new Date() }) {
  assertSemver(version);
  assertReleaseTag(tag, version);
  prepareOutputDir(outputDir);
  const windows = readCollectedWindowsAssets(windowsDir, version);
  const macos = readCollectedMacosAssets(macosDir, version);
  const artifacts = [
    windows.nsis,
    windows.nsisSignature,
    windows.msi,
    windows.msiSignature,
    macos.appArchive,
    macos.appArchiveSignature,
    macos.dmg,
    ...(macos.dmgSignature ? [macos.dmgSignature] : []),
  ];
  const copied = artifacts.map((artifact) => copyAsset(artifact, outputDir));
  const manifest = {
    version,
    notes: notes ?? `Rifter Desktop ${version}`,
    pub_date: now.toISOString(),
    platforms: {
      'windows-x86_64-nsis': manifestEntry(tag, windows.nsis, windows.nsisSignature),
      'windows-x86_64-msi': manifestEntry(tag, windows.msi, windows.msiSignature),
      'darwin-aarch64-app': manifestEntry(tag, macos.appArchive, macos.appArchiveSignature),
      'darwin-x86_64-app': manifestEntry(tag, macos.appArchive, macos.appArchiveSignature),
    },
  };
  fs.writeFileSync(path.join(outputDir, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return { manifest, copied };
}

function requireValues(values, names) {
  for (const name of names) {
    if (!values[name]) {
      throw new ReleaseInputError(`Missing required --${name}`);
    }
  }
}

function run(argv) {
  const [command, ...rest] = argv;
  const { values: rawValues } = parseArgs({
    args: rest,
    options: {
      platform: { type: 'string' },
      'bundle-dir': { type: 'string' },
      directory: { type: 'string' },
      'output-dir': { type: 'string' },
      version: { type: 'string' },
      tag: { type: 'string' },
      'windows-dir': { type: 'string' },
      'macos-dir': { type: 'string' },
      notes: { type: 'string' },
      'repository-root': { type: 'string' },
      'config-path': { type: 'string' },
      'public-key-path': { type: 'string' },
    },
    strict: true,
  });
  const values = Object.fromEntries(
    Object.entries(rawValues).map(([name, value]) => [
      name.replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase()),
      value,
    ]),
  );
  const repositoryRoot = values.repositoryRoot ?? process.cwd();
  const publicKeyPath = values.publicKeyPath ?? path.join(repositoryRoot, 'apps/desktop/src-tauri/updater.pub');

  if (command === 'validate-public-key') {
    readUpdaterPublicKey(publicKeyPath);
    console.log('Updater public key has the expected Tauri format');
    return;
  }

  if (command === 'write-public-key') {
    requireValues(values, ['configPath']);
    writeUpdaterPublicKey(publicKeyPath, values.configPath);
    console.log('Updater public key was written to the release build configuration');
    return;
  }

  if (command === 'validate-version') {
    requireValues(values, ['version']);
    assertSemver(values.version);
    assertMatchingProjectVersions(values.version, repositoryRoot);
    console.log('Desktop release version matches the project metadata');
    return;
  }

  if (command === 'verify-signatures') {
    requireValues(values, ['version', 'windowsDir', 'macosDir']);
    assertMatchingProjectVersions(values.version, repositoryRoot);
    const verified = verifyReleaseSignatures({
      version: values.version,
      windowsDir: values.windowsDir,
      macosDir: values.macosDir,
      publicKeyPath,
    });
    console.log(`Verified ${verified.length} updater artifact signatures`);
    return;
  }

  if (command === 'write-digests') {
    requireValues(values, ['directory']);
    const digestPath = writeArtifactDigests({ directory: values.directory });
    console.log(`Wrote artifact digests to ${digestPath}`);
    return;
  }

  if (command === 'verify-digests') {
    requireValues(values, ['directory']);
    const verified = verifyArtifactDigests({ directory: values.directory });
    console.log(`Verified ${verified.length} artifact digests in ${values.directory}`);
    return;
  }

  requireValues(values, ['outputDir', 'version']);
  assertMatchingProjectVersions(values.version, repositoryRoot);

  if (command === 'collect-unsigned') {
    requireValues(values, ['platform', 'bundleDir']);
    const copied = collectUnsignedPlatformAssets({
      platform: values.platform,
      bundleDir: values.bundleDir,
      outputDir: values.outputDir,
      version: values.version,
    });
    console.log(`Collected ${copied.length} unsigned release assets in ${values.outputDir}`);
    return;
  }

  if (command === 'collect') {
    requireValues(values, ['platform', 'bundleDir']);
    const copied = collectPlatformAssets({
      platform: values.platform,
      bundleDir: values.bundleDir,
      outputDir: values.outputDir,
      version: values.version,
    });
    console.log(`Collected ${copied.length} release assets in ${values.outputDir}`);
    return;
  }

  if (command === 'manifest') {
    requireValues(values, ['tag', 'windowsDir', 'macosDir']);
    const result = buildUpdaterManifest({
      version: values.version,
      tag: values.tag,
      windowsDir: values.windowsDir,
      macosDir: values.macosDir,
      outputDir: values.outputDir,
      notes: values.notes,
    });
    console.log(`Wrote updater manifest with ${Object.keys(result.manifest.platforms).length} platform entries`);
    return;
  }

  throw new ReleaseInputError(`Unknown command: ${command ?? '(missing)'}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    run(process.argv.slice(2));
  } catch (error) {
    console.error(
      error instanceof ReleaseInputError
        ? error.message
        : `Unexpected desktop release failure: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    process.exitCode = 1;
  }
}
