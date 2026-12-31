import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Alert } from '../src/app/service.ts';
import { SiteService } from '../src/app/service.ts';
import { SiteStore } from '../src/app/store.ts';
import type { PageReply } from '../src/engine/types.ts';
import { directoryFor, failWith, fakeNetwork, NOW } from './fakeNetwork.ts';

let folder: string;
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'csw-'));
});
afterEach(() => rm(folder, { recursive: true }));

function setup(path = join(folder, 'sites.json')) {
  const { network } = fakeNetwork();
  const alerts: Alert[] = [];
  const store = new SiteStore(path);
  const service = new SiteService({
    store,
    network,
    directory: directoryFor(network),
    onChange: () => undefined,
    onAlert: (alert) => alerts.push(alert),
  });
  const idle = async () => {
    await vi.waitFor(() => expect(service.state().busy).toEqual({}));
    await store.settled();
  };
  return { service, store, network, idle, alerts };
}
const input = (address: string, label = '', note = '') => ({ address, label, note });

describe('the list of websites', () => {
  it('adds, checks and saves a website', async () => {
    const { service, store, idle } = setup();
    expect(await service.add(input('https://example.com/x', ' Client ', 'Hi'))).toMatchObject({
      ok: true,
    });
    await idle();
    const [entry] = service.state().sites;
    expect(entry).toMatchObject({ label: 'Client', note: 'Hi', result: { status: 'green' } });
    expect((await store.load()).sites).toEqual([entry]);
  });

  it('refuses a duplicate, a bad domain and a label that is too long', async () => {
    const { service, idle } = setup();
    await service.add(input('example.com'));
    expect(await service.add(input('www.example.com'))).toEqual({
      ok: false,
      reason: 'example.com is already in your list.',
    });
    expect((await service.add(input('nope'))).ok).toBe(false);
    expect((await service.add(input('other.com', 'x'.repeat(101)))).ok).toBe(false);
    expect(service.state().sites).toHaveLength(1);
    await idle();
  });

  it('keeps results when only the label changes, and drops them when the domain changes', async () => {
    const { service, idle } = setup();
    const added = await service.add(input('example.com'));
    const id = added.ok ? added.id : '';
    await idle();
    await service.edit(id, input('example.com', 'New name'));
    expect(service.state().sites[0]).toMatchObject({
      label: 'New name',
      result: { status: 'green' },
    });
    await service.edit(id, input('example.net'));
    await idle();
    expect(service.state().sites[0]?.result?.site.domain).toBe('example.net');
  });

  it('checks the new domain when it is edited during a check', async () => {
    const { service, network, idle } = setup();
    let open: (reply: PageReply) => void = () => undefined;
    network.getPage = (url) =>
      url.includes('example.com')
        ? new Promise((resolve) => (open = resolve))
        : Promise.resolve({ status: 200 });
    const added = await service.add(input('example.com'));
    const id = added.ok ? added.id : '';
    await service.edit(id, input('example.net'));
    open({ status: 200 });
    await idle();
    expect(service.state().sites[0]?.result?.site.domain).toBe('example.net');
  });

  it('does not bring back a website deleted during its check', async () => {
    const { service, idle } = setup();
    const added = await service.add(input('example.com'));
    await service.delete(added.ok ? added.id : '');
    await idle();
    expect(service.state().sites).toEqual([]);
  });

  it('finishes a first check that was cut short by closing the app', async () => {
    const first = setup();
    await first.store.save([
      {
        id: '1',
        site: { domain: 'example.com', host: 'example.com', registeredDomain: 'example.com' },
        label: '',
        note: '',
      },
    ]);
    const second = setup();
    await second.service.load();
    await second.idle();
    expect(second.service.state().sites[0]?.result?.status).toBe('green');
  });

  it('tells the user when a check stops because of a fault', async () => {
    const { service, network, idle } = setup();
    network.now = () => {
      throw new Error('test');
    };
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const state = vi.spyOn(service, 'state').mockReturnValue({ sites: [], busy: {} });
    await service.add(input('example.com'));
    state.mockRestore();
    network.now = () => NOW;
    await idle();
    expect(service.state().notice).toContain('stopped');
    quiet.mockRestore();
  });

  it('counts days again when time has passed since the check', async () => {
    const { service, network, idle } = setup();
    await service.add(input('example.com'));
    await idle();
    expect(service.state().sites[0]?.result).toMatchObject({
      status: 'green',
      ssl: { daysLeft: 60 },
    });
    network.now = () => new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + 55, 9);
    expect(service.state().sites[0]?.result).toMatchObject({
      status: 'red',
      ssl: { daysLeft: 5, status: 'red', reason: 'The certificate ends in 5 days.' },
    });
  });

  it('tells the user when saving fails', async () => {
    await writeFile(join(folder, 'file'), '');
    const { service, idle } = setup(join(folder, 'file', 'sites.json'));
    await service.add(input('example.com'));
    await idle();
    expect(service.state().notice).toContain('could not be saved');
  });
});

describe('import', () => {
  it('imports the sample file and explains the 3 bad lines', async () => {
    const { service, store, idle } = setup();
    const save = vi.spyOn(store, 'save');
    const text = await readFile(join('samples', 'sample-20-domains.csv'), 'utf8');
    const summary = await service.importCsv(text);
    // The first save holds the whole import. It is not saved site by site.
    expect(save.mock.calls[0]?.[0]).toHaveLength(17);
    expect(summary.added).toBe(17);
    expect(summary.skipped).toEqual([
      {
        line: 8,
        text: 'not a domain',
        reason: 'This contains characters a domain name cannot have.',
      },
      { line: 13, text: 'www.wikipedia.org', reason: 'wikipedia.org is already in your list.' },
      {
        line: 18,
        text: 'info@example.com',
        reason: 'This looks like an email address, not a website.',
      },
    ]);
    await idle();
  });

  it('can import its own export', async () => {
    const first = setup();
    await first.service.add(input('www.example.com', '=1+1', 'Two lines\nand a "quote", ok'));
    await first.idle();
    const second = setup(join(folder, 'other.json'));
    expect(await second.service.importCsv(first.service.exportCsv())).toEqual({
      added: 1,
      skipped: [],
    });
    expect(second.service.state().sites[0]).toMatchObject({
      site: { host: 'www.example.com' },
      label: '=1+1',
      note: 'Two lines\nand a "quote", ok',
    });
    await second.idle();
  });
});

const HOUR = 60 * 60 * 1000;
const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR);

describe('the daily check', () => {
  it('checks a site again after 24 hours, not before', async () => {
    const { service, network, idle } = setup();
    await service.add(input('example.com'));
    await idle();
    network.now = () => later(23.9);
    service.checkDue();
    expect(service.state().busy).toEqual({});
    network.now = () => later(24);
    service.checkDue();
    expect(Object.keys(service.state().busy)).toHaveLength(1);
    await idle();
    expect(service.state().sites[0]?.result?.checkedAt).toEqual(later(24));
  });

  it('checks old results when the app starts', async () => {
    const first = setup();
    await first.service.add(input('example.com'));
    await first.idle();
    const second = setup();
    second.network.now = () => later(30);
    await second.service.load();
    await second.idle();
    expect(second.service.state().sites[0]?.result?.checkedAt).toEqual(later(30));
  });

  it('tries again after an hour when the site could not be reached at all', async () => {
    const { service, network, idle } = setup();
    const getPage = network.getPage.bind(network);
    const resolve4 = network.resolve4.bind(network);
    network.getPage = () => Promise.reject(failWith('ENOTFOUND'));
    network.resolve4 = () => Promise.reject(failWith('ECONNREFUSED'));
    await service.add(input('example.com'));
    await idle();
    expect(service.state().sites[0]?.result?.status).toBe('grey');
    network.getPage = getPage;
    network.resolve4 = resolve4;
    network.now = () => later(0.5);
    service.checkDue();
    expect(service.state().busy).toEqual({});
    network.now = () => later(1);
    service.checkDue();
    await idle();
    expect(service.state().sites[0]?.result?.status).toBe('green');
  });
});

describe('notifications', () => {
  /** example.com, with a switch to take it down and bring it back. */
  function watched(path?: string) {
    const all = setup(path);
    let down = false;
    const getPage = all.network.getPage.bind(all.network);
    all.network.getPage = (url, ms) => (down ? Promise.resolve({ status: 500 }) : getPage(url, ms));
    const check = async (isDown: boolean, hours: number) => {
      down = isDown;
      all.network.now = () => later(hours);
      all.service.checkAll();
      await all.idle();
    };
    return { ...all, check };
  }

  it('tells the user once when a site turns red', async () => {
    const { service, alerts, check, idle } = watched();
    await service.add(input('example.com', 'Client'));
    await idle();
    expect(alerts).toEqual([]);
    await check(true, 1);
    expect(alerts).toEqual([
      {
        title: 'example.com (Client) needs attention',
        body: 'The server answered with an error of its own (code 500).',
      },
    ]);
    await check(true, 2);
    await check(true, 30);
    expect(alerts).toHaveLength(1);
  });

  it('is sent at most once a day for a site that goes up and down', async () => {
    const { service, alerts, check, idle } = watched();
    await service.add(input('example.com'));
    await idle();
    await check(true, 1);
    await check(false, 2);
    await check(true, 3);
    expect(alerts).toHaveLength(1);
    await check(false, 25);
    await check(true, 26);
    expect(alerts).toHaveLength(2);
  });

  it('is not repeated after a restart', async () => {
    const first = watched();
    await first.service.add(input('example.com'));
    await first.idle();
    await first.check(true, 1);
    const second = watched();
    await second.service.load();
    await second.check(false, 2);
    await second.check(true, 3);
    expect(second.alerts).toEqual([]);
  });

  it('is sent after a restart when the app closed before it could be shown', async () => {
    const { service, store, alerts, idle } = setup();
    await service.add(input('example.com'));
    await idle();
    const [entry] = service.state().sites;
    if (!entry?.result) throw new Error('No result');
    const web = { ...entry.result.web, status: 'red' as const, reason: 'Down.' };
    await store.save([{ ...entry, alertPending: true, result: { ...entry.result, web } }]);
    const second = setup();
    await second.service.load();
    await second.idle();
    expect(second.alerts).toEqual([{ title: 'example.com needs attention', body: 'Down.' }]);
    expect(alerts).toEqual([]);
  });

  it('is one message when several sites turn red together', async () => {
    const { service, alerts, idle, network } = setup();
    network.getPage = () => Promise.resolve({ status: 500 });
    await service.importCsv('domain\na.com\nb.com\nc.com\nd.com\ne.com\nf.com\ng.com');
    await idle();
    expect(alerts).toEqual([
      { title: '7 websites need attention', body: 'a.com, b.com, c.com, d.com, e.com and 2 more' },
    ]);
  });
});
