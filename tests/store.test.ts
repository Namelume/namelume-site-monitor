import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TrackedSite } from '../src/app/api.ts';
import { SiteStore } from '../src/app/store.ts';
import { checkSite } from '../src/engine/checkSite.ts';
import { directoryFor, fakeNetwork } from './fakeNetwork.ts';

const site = { domain: 'example.com', host: 'example.com', registeredDomain: 'example.com' };
const entry = (id: string): TrackedSite => ({ id, site, label: 'Client', note: '' });

let folder: string;
let path: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'csw-'));
  path = join(folder, 'inside', 'sites.json');
});
afterEach(() => rm(folder, { recursive: true }));

describe('saving the list', () => {
  it('starts empty', async () => {
    expect(await new SiteStore(path).load()).toEqual({ sites: [] });
  });

  it('gives back exactly what was saved, including dates', async () => {
    const { network } = fakeNetwork();
    const result = await checkSite(site, network, directoryFor(network));
    const sites = [{ ...entry('1'), result }];
    await new SiteStore(path).save(sites);
    const loaded = await new SiteStore(path).load();
    expect(loaded.sites).toEqual(sites);
    expect(loaded.sites[0]?.result?.ssl.expiresAt).toBeInstanceOf(Date);
  });

  it('keeps the newest list when several saves are started together', async () => {
    const store = new SiteStore(path);
    await Promise.all(['1', '2', '3'].map((id) => store.save([entry(id)])));
    expect((await store.load()).sites).toEqual([entry('3')]);
    expect(await readdir(join(folder, 'inside'))).toEqual(['sites.json']);
  });

  it.each(['{ broken', '{"format":2,"sites":[]}', '{"format":1,"sites":[{"id":1}]}', 'null'])(
    'keeps a damaged file aside: %s',
    async (text) => {
      path = join(folder, 'sites.json');
      await writeFile(path, text);
      const { sites, damagedCopy } = await new SiteStore(path).load();
      expect(sites).toEqual([]);
      expect(await readFile(damagedCopy ?? '', 'utf8')).toBe(text);
    },
  );
});
