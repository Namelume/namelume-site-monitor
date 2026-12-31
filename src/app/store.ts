import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import type { TrackedSite } from './api.ts';

const FORMAT = 1;
const DATE_FIELDS = new Set(['expiresAt', 'createdAt', 'checkedAt']);

/** Dates are saved as text, so turn them back into dates when reading. */
function reviveDates(key: string, value: unknown): unknown {
  return DATE_FIELDS.has(key) && typeof value === 'string' ? new Date(value) : value;
}

function parseFile(text: string): TrackedSite[] {
  const data = JSON.parse(text, reviveDates) as { format?: unknown; sites?: unknown } | null;
  if (data?.format !== FORMAT || !Array.isArray(data.sites)) throw new Error('Unknown format');
  for (const entry of data.sites as (Partial<TrackedSite> | null)[]) {
    const names = [entry?.id, entry?.label, entry?.note, entry?.site?.domain, entry?.site?.host];
    if (!names.every((name) => typeof name === 'string')) throw new Error('Damaged entry');
  }
  return data.sites as TrackedSite[];
}

/** On Windows, antivirus can hold a file for a moment. Try a few times before giving up. */
async function replaceFile(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await rename(from, to);
    } catch (error) {
      if (attempt === 5) throw error;
      await wait(attempt * 50);
    }
  }
}

/** Keeps the user's list in one file on this computer. */
export class SiteStore {
  readonly #path: string;
  #saving: Promise<void> = Promise.resolve();

  constructor(path: string) {
    this.#path = path;
  }

  /** Reads the list. A damaged file is kept aside, never deleted. */
  async load(): Promise<{ sites: TrackedSite[]; damagedCopy?: string }> {
    let text: string;
    try {
      text = await readFile(this.#path, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { sites: [] };
      throw error;
    }
    try {
      return { sites: parseFile(text) };
    } catch {
      const damagedCopy = `${this.#path}.damaged-${Date.now()}`;
      await replaceFile(this.#path, damagedCopy);
      return { sites: [], damagedCopy };
    }
  }

  /** Writes a new file first and then swaps it in, so a crash cannot damage the list. */
  save(sites: TrackedSite[]): Promise<void> {
    const text = JSON.stringify({ format: FORMAT, sites }, null, 2);
    const next = this.#saving.then(async () => {
      await mkdir(dirname(this.#path), { recursive: true });
      const temporary = `${this.#path}.new`;
      await writeFile(temporary, text, { flush: true });
      await replaceFile(temporary, this.#path);
    });
    this.#saving = next.catch(() => undefined);
    return next;
  }

  /** Resolves when every save that was started has finished. */
  settled(): Promise<void> {
    return this.#saving;
  }
}
