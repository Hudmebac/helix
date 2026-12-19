// Builds the Windows installer, puts it in downloads/ and verifies the signature
// when a code-signing certificate is configured.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signingConfigured, verifyFile } from './windows-sign.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
if (!existsSync(cli)) {
  console.error('Tauri CLI is missing. Run npm install first.');
  process.exit(1);
}

console.log('Building HELIX Windows installer...');
const build = spawnSync(process.execPath, [cli, 'build', '--bundles', 'nsis'], { cwd: root, stdio: 'inherit' });
if (build.status !== 0) process.exit(build.status ?? 1);

const bundleDir = join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const installers = existsSync(bundleDir)
  ? readdirSync(bundleDir).filter((name) => /setup\.exe$/i.test(name)).map((name) => join(bundleDir, name))
  : [];
if (installers.length === 0) {
  console.error(`No NSIS installer found in ${bundleDir}`);
  process.exit(1);
}
const newest = installers.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];

const downloadDir = join(root, 'downloads');
mkdirSync(downloadDir, { recursive: true });
const dest = join(downloadDir, 'HELIX-Setup.exe');
copyFileSync(newest, dest);

const bytes = readFileSync(dest);
const sha256 = createHash('sha256').update(bytes).digest('hex');
writeFileSync(join(downloadDir, 'HELIX-Setup.exe.sha256'), `${sha256}  HELIX-Setup.exe\n`);

console.log(`\nInstaller: ${newest}`);
console.log(`Published: ${dest}`);
console.log(`     Size: ${(bytes.length / (1024 * 1024)).toFixed(1)} MB`);
console.log(`   SHA256: ${sha256}`);

if (signingConfigured()) {
  console.log('\nVerifying the installer signature...');
  if (!verifyFile(dest)) {
    console.error('Signature verification failed.');
    process.exit(1);
  }
  console.log('Signature verified.');
} else {
  console.log('\nNo code-signing certificate configured; Setup.exe is unsigned.');
  console.log('Set HELIX_SIGN_PFX (+ HELIX_SIGN_PFX_PASSWORD) or HELIX_SIGN_THUMBPRINT to sign automatically. See README.');
}
