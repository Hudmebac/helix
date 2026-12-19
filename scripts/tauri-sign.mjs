// Tauri runs this for every Windows binary it builds (app exe, uninstaller, installer).
// With no certificate configured it exits cleanly and the build stays unsigned.
import { signFile, signingConfigured } from './windows-sign.mjs';

const file = process.argv[2];
if (!file) {
  console.error('tauri-sign: missing file path');
  process.exit(1);
}
if (!signingConfigured()) {
  console.log(`[sign] no certificate configured; left unsigned: ${file}`);
  process.exit(0);
}
try {
  signFile(file);
} catch (error) {
  console.error(`[sign] ${error.message}`);
  process.exit(1);
}
