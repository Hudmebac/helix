// Builds the Windows installer, verifies its signature when a code-signing
// certificate is configured, and publishes it as a GitHub release asset.
// The live site's Download button points at:
//   https://github.com/<owner>/<repo>/releases/latest/download/HELIX-Setup.exe
// Publishing uses GH_TOKEN or GITHUB_TOKEN (repo scope), or the local git
// credential helper. GITHUB_REPOSITORY=owner/repo overrides the git remote.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { signingConfigured, verifyFile } from './windows-sign.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cli = join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
const ASSET_NAME = 'HELIX-Setup.exe';
const CHECKSUM_NAME = `${ASSET_NAME}.sha256`;
const API = 'https://api.github.com';

function getRepo() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY.trim();
  const remote = spawnSync('git', ['remote', 'get-url', 'origin'], { cwd: root, encoding: 'utf8' });
  const url = remote.status === 0 ? remote.stdout.trim().replace(/\.git$/, '') : '';
  const match = url.match(/github\.com[:/]([^/\s]+)\/([^/\s]+)$/);
  if (!match) {
    throw new Error('Cannot find the GitHub repository from the origin remote. Set GITHUB_REPOSITORY=owner/repo.');
  }
  return `${match[1]}/${match[2]}`;
}

function getToken() {
  const fromEnv = (process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '').trim();
  if (fromEnv) return fromEnv;
  const filled = spawnSync('git', ['credential', 'fill'], {
    cwd: root,
    input: 'protocol=https\nhost=github.com\n\n',
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  const match = filled.status === 0 ? filled.stdout.match(/^password=(.+)$/m) : null;
  return match ? match[1].trim() : '';
}

function releaseNotes(repo, version) {
  const lines = [
    `Windows 10/11 installer for HELIX ${version}.`,
    '',
    '- Run `HELIX-Setup.exe`, choose your install folder, then click **Install**.',
    '- Open HELIX from the Start menu or the desktop shortcut. It plays offline.',
    '- No administrator rights are needed.',
    `- \`${CHECKSUM_NAME}\` holds the SHA-256 checksum of the installer.`,
  ];
  if (!signingConfigured()) {
    lines.push('', 'This build is not code-signed yet. If Windows shows a SmartScreen warning, click **More info**, then **Run anyway**.');
  }
  lines.push('', `Install notes: https://github.com/${repo}#download-the-windows-app`);
  return lines.join('\n');
}

// GitHub's download CDN can serve the previous file for about a minute after
// an asset is replaced, so poll the public URL until both assets match.
async function verifyPublished(base, sha256, checksum) {
  const timeoutMs = 240000;
  const deadline = Date.now() + timeoutMs;
  let detail = 'no response';
  let attempt = 0;
  while (Date.now() < deadline) {
    attempt += 1;
    try {
      const res = await fetch(`${base}/${ASSET_NAME}`, { redirect: 'follow' });
      if (res.ok) {
        const bytes = Buffer.from(await res.arrayBuffer());
        const hash = createHash('sha256').update(bytes).digest('hex');
        if (hash === sha256) {
          const sumRes = await fetch(`${base}/${CHECKSUM_NAME}`, { redirect: 'follow' });
          if (sumRes.ok) {
            const sum = (await sumRes.text()).trim();
            if (sum === checksum.trim()) return attempt;
            detail = 'the checksum asset still shows the earlier file';
          } else {
            detail = `checksum download returned HTTP ${sumRes.status}`;
          }
        } else {
          detail = `download returned ${bytes.length} bytes with SHA-256 ${hash}`;
        }
      } else {
        detail = `download returned HTTP ${res.status}`;
      }
    } catch (error) {
      detail = error.message;
    }
    if (Date.now() + 5000 >= deadline) break;
    if (attempt === 1 || attempt % 6 === 0) {
      console.log(`Waiting for the public download to update (${detail})...`);
    }
    await new Promise((resolveDelay) => setTimeout(resolveDelay, 5000));
  }
  const error = new Error(
    `The public download did not match the new installer within ${timeoutMs / 1000}s (${detail}). `
    + 'The release assets were uploaded; try the public download again shortly.',
  );
  error.uploaded = true;
  throw error;
}

async function publishRelease({ version, tag, bytes, sha256, checksum }) {
  const repo = getRepo();
  const token = getToken();
  if (!token) {
    throw new Error('No GitHub token. Set GH_TOKEN or GITHUB_TOKEN (repo scope), or sign in with git so the credential helper works.');
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'helix-installer-build',
  };
  const repoApi = `${API}/repos/${repo}`;
  const call = async (method, url, body) => {
    const res = await fetch(url, { method, headers, body });
    if (!res.ok) {
      const detail = (await res.text()).replace(/\s+/g, ' ').slice(0, 240);
      const error = new Error(`${method} ${url.replace(repoApi, '')}: ${res.status} ${detail}`);
      error.status = res.status;
      throw error;
    }
    return res.status === 204 ? null : res.json();
  };
  const upload = async (releaseId, name, body, contentType) => {
    const url = `https://uploads.github.com/repos/${repo}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': contentType },
      body,
    });
    if (!res.ok) {
      const detail = (await res.text()).replace(/\s+/g, ' ').slice(0, 240);
      throw new Error(`Upload ${name} failed: ${res.status} ${detail}`);
    }
    const asset = await res.json();
    console.log(`Uploaded ${asset.name} (${asset.size} bytes)`);
  };

  let release = null;
  try {
    release = await call('GET', `${repoApi}/releases/tags/${tag}`);
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  if (release) {
    console.log(`\nUpdating GitHub release ${tag} in ${repo}...`);
  } else {
    console.log(`\nCreating GitHub release ${tag} in ${repo}...`);
    release = await call('POST', `${repoApi}/releases`, JSON.stringify({
      tag_name: tag,
      name: `HELIX ${tag}`,
      body: releaseNotes(repo, version),
      draft: false,
      prerelease: false,
      make_latest: 'true',
    }));
  }

  for (const asset of release.assets || []) {
    if (asset.name === ASSET_NAME || asset.name === CHECKSUM_NAME) {
      await call('DELETE', `${repoApi}/releases/assets/${asset.id}`);
      console.log(`Removed old asset ${asset.name}`);
    }
  }

  await upload(release.id, ASSET_NAME, bytes, 'application/octet-stream');
  await upload(release.id, CHECKSUM_NAME, Buffer.from(checksum), 'text/plain; charset=utf-8');

  const base = `https://github.com/${repo}/releases/latest/download`;
  const attempts = await verifyPublished(base, sha256, checksum);

  console.log(`\nPublished to GitHub release ${tag}:`);
  console.log(`  ${base}/${ASSET_NAME}`);
  console.log(`  ${base}/${CHECKSUM_NAME}`);
  console.log(`\nDownloaded the public release asset and confirmed its SHA-256 matches the build (${attempts} ${attempts === 1 ? 'check' : 'checks'}).`);
}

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

const tauriConfig = JSON.parse(readFileSync(join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const version = tauriConfig.version;
const tag = `v${version}`;
const bytes = readFileSync(newest);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const checksum = `${sha256}  ${ASSET_NAME}\n`;

console.log(`\nInstaller: ${newest}`);
console.log(`  Version: ${version}`);
console.log(`     Size: ${(bytes.length / (1024 * 1024)).toFixed(1)} MB`);
console.log(`   SHA256: ${sha256}`);

if (signingConfigured()) {
  console.log('\nVerifying the installer signature...');
  if (!verifyFile(newest)) {
    console.error('Signature verification failed. Nothing was published.');
    process.exit(1);
  }
  console.log('Signature verified.');
} else {
  console.log('\nNo code-signing certificate configured; Setup.exe is unsigned.');
  console.log('Set HELIX_SIGN_PFX (+ HELIX_SIGN_PFX_PASSWORD) or HELIX_SIGN_THUMBPRINT to sign automatically. See README.');
}

try {
  await publishRelease({ version, tag, bytes, sha256, checksum });
} catch (error) {
  console.error(`\nPublish failed: ${error.message}`);
  if (!error.uploaded) {
    console.error(`The installer was built at ${newest}, but the GitHub release was not updated.`);
  }
  process.exit(1);
}
