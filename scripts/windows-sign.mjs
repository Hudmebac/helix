// Signs Windows files with signtool when a certificate is configured.
// Configure one of:
//   HELIX_SIGN_PFX (+ optional HELIX_SIGN_PFX_PASSWORD) — a .pfx file
//   HELIX_SIGN_THUMBPRINT — a certificate already in the Windows certificate store
// Optional: HELIX_SIGN_TIMESTAMP_URL, HELIX_SIGNTOOL (full path to signtool.exe).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function signingConfigured() {
  return Boolean(process.env.HELIX_SIGN_PFX || process.env.HELIX_SIGN_THUMBPRINT);
}

export function findSigntool() {
  const fromEnv = process.env.HELIX_SIGNTOOL;
  if (fromEnv && existsSync(fromEnv)) return fromEnv;

  const where = spawnSync('where', ['signtool.exe'], { encoding: 'utf8' });
  if (where.status === 0) {
    const first = where.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
    if (first && existsSync(first)) return first;
  }

  const candidates = [];
  for (const base of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean)) {
    const kits = join(base, 'Windows Kits', '10', 'bin');
    if (existsSync(kits)) {
      const versions = readdirSync(kits).filter((name) => /^\d+\./.test(name)).sort().reverse();
      for (const version of versions) candidates.push(join(kits, version, 'x64', 'signtool.exe'));
    }
    candidates.push(join(base, 'Windows Kits', '10', 'App Certification Kit', 'signtool.exe'));
  }
  return candidates.find((candidate) => existsSync(candidate)) || null;
}

export function signFile(file) {
  if (!signingConfigured()) return { signed: false };
  const signtool = findSigntool();
  if (!signtool) {
    throw new Error('Signing was requested, but signtool.exe was not found. Install the Windows SDK or set HELIX_SIGNTOOL.');
  }
  const timestamp = process.env.HELIX_SIGN_TIMESTAMP_URL || 'http://timestamp.digicert.com';
  const args = ['sign', '/fd', 'SHA256', '/tr', timestamp, '/td', 'SHA256'];
  const pfx = process.env.HELIX_SIGN_PFX;
  if (pfx) {
    args.push('/f', pfx);
    if (process.env.HELIX_SIGN_PFX_PASSWORD) args.push('/p', process.env.HELIX_SIGN_PFX_PASSWORD);
  } else {
    args.push('/sha1', process.env.HELIX_SIGN_THUMBPRINT.replace(/\s+/g, ''));
  }
  args.push(file);
  console.log(`[sign] signing ${file}`);
  const result = spawnSync(signtool, args, { stdio: 'inherit' });
  if (result.status !== 0) throw new Error(`signtool sign failed with exit code ${result.status}`);
  return { signed: true, signtool };
}

export function verifyFile(file) {
  const signtool = findSigntool();
  if (!signtool) throw new Error('signtool.exe was not found; cannot verify the signature.');
  const result = spawnSync(signtool, ['verify', '/pa', '/v', file], { stdio: 'inherit' });
  return result.status === 0;
}
