import { createHash } from 'node:crypto';
import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { buildApp } from './build.ts';

const root = join(import.meta.dirname, '..');
const release = join(root, 'release');

// Keep the large downloads inside this project folder, not on the C: drive.
process.env.electron_config_cache ??= join(root, '.cache', 'electron');
process.env.ELECTRON_BUILDER_CACHE ??= join(root, '.cache', 'electron-builder');

console.log('Preparing the app...');
await buildApp();

console.log('Making the installer. This takes a few minutes...');
await rm(release, { recursive: true, force: true });
// Loaded here, because it reads the folders above as soon as it is loaded.
const { build, Platform } = await import('electron-builder');
await build({
  projectDir: root,
  config: join(root, 'electron-builder.yml'),
  targets: Platform.WINDOWS.createTarget(),
  publish: 'never',
});

// Lets people check that a download is exactly the file we made.
const files = (await readdir(release)).filter((name) => /\.(exe|zip)$/.test(name)).sort();
const sums = await Promise.all(
  files.map(async (name) => {
    const hash = createHash('sha256').update(await readFile(join(release, name)));
    return `${hash.digest('hex')}  ${name}`;
  }),
);
await writeFile(join(release, 'SHA256SUMS.txt'), `${sums.join('\n')}\n`);
console.log(`Finished. The files are in the "release" folder:\n${files.join('\n')}`);
