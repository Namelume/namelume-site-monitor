import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { buildApp } from './build.ts';

const root = join(import.meta.dirname, '..');

// Keep Electron's large download inside this project folder, not on the C: drive.
process.env.electron_config_cache ??= join(root, '.cache', 'electron');
// Some editors set this, and then no window would open.
delete process.env.ELECTRON_RUN_AS_NODE;

console.log('Preparing the app...');
await buildApp();

// Downloads Electron the first time, then gives the place where it is.
const electron = createRequire(import.meta.url)('electron') as unknown as string;
console.log('Opening the window. Closing it stops the app.');
spawn(electron, [root, ...process.argv.slice(2)], { stdio: 'inherit' }).on('close', (code) => {
  process.exitCode = code ?? 1;
});
