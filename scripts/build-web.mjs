// Copies the static game into dist/ so the desktop app embeds only what it needs.
import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
for (const file of ['index.html', 'styles.css']) {
  await cp(join(root, file), join(dist, file));
}
for (const dir of ['src', 'vendor']) {
  await cp(join(root, dir), join(dist, dir), { recursive: true });
}
console.log(`Web bundle ready in ${dist}`);
