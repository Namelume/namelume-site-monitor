import { copyFile, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'vite';

const root = join(import.meta.dirname, '..');
const outDir = join(root, 'dist');
const shared = { configFile: false, logLevel: 'warn' } as const;

/** The libraries whose code is packed into the app. Their licences must travel with it. */
const LIBRARIES = ['react', 'react-dom', 'scheduler', 'tldts', 'tldts-core'];

async function writeLicences(): Promise<void> {
  const parts = await Promise.all(
    LIBRARIES.map(async (name) => {
      const folder = join(root, 'node_modules', name);
      const { version } = JSON.parse(await readFile(join(folder, 'package.json'), 'utf8')) as {
        version: string;
      };
      const file = (await readdir(folder)).find((entry) => /^licen[cs]e/i.test(entry));
      if (!file) throw new Error(`No licence file found for ${name}`);
      return `${name} ${version}\n\n${(await readFile(join(folder, file), 'utf8')).trim()}`;
    }),
  );
  const intro =
    'Namelume Site Monitor contains code from these libraries. The licences of Electron and Chromium are in separate files.';
  const line = `\n\n${'-'.repeat(70)}\n\n`;
  await writeFile(join(outDir, 'THIRD-PARTY-LICENSES.txt'), `${[intro, ...parts].join(line)}\n`);
}

/** Packs the app into the "dist" folder. */
export async function buildApp(): Promise<void> {
  await build({
    ...shared,
    root: join(root, 'src', 'window'),
    base: './',
    build: { outDir: join(outDir, 'window'), emptyOutDir: true },
  });
  for (const [entry, file, format] of [
    ['main.ts', 'main.js', 'es'],
    ['preload.ts', 'preload.cjs', 'cjs'],
  ] as const) {
    await build({
      ...shared,
      root,
      ssr: { noExternal: true, external: ['electron'] },
      build: {
        ssr: join(root, 'src', 'app', entry),
        outDir,
        emptyOutDir: false,
        target: 'node24',
        rollupOptions: { output: { format, entryFileNames: file } },
      },
    });
  }
  await copyFile(join(root, 'assets', 'icon.png'), join(outDir, 'icon.png'));
  await writeLicences();
}

if (import.meta.main) await buildApp();
