import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { CachedList, ListCache } from './bootstrap.ts';

/** Keeps the registry list in a file on this computer. */
export function fileCache(path: string): ListCache {
  return {
    async read() {
      try {
        const data = JSON.parse(await readFile(path, 'utf8')) as Partial<CachedList> | null;
        if (typeof data?.savedAt !== 'number' || typeof data.servers !== 'object') return undefined;
        return data.servers === null ? undefined : (data as CachedList);
      } catch {
        return undefined; // Missing or damaged: it will be downloaded again.
      }
    },
    async write(list) {
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, JSON.stringify(list));
    },
  };
}
