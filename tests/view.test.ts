import { describe, expect, it } from 'vitest';
import type { TrackedSite } from '../src/app/api.ts';
import type { SiteResult, Status } from '../src/engine/types.ts';
import { countByStatus, filterSites, formatDays, sortSites } from '../src/window/view.ts';
import { inDays, NOW } from './fakeNetwork.ts';

function entry(domain: string, status?: Status, days?: number, label = ''): TrackedSite {
  const site = { domain, host: domain, registeredDomain: domain };
  const check = { status: status ?? 'green', reason: '' };
  const result: SiteResult = {
    site,
    status: check.status,
    checkedAt: NOW,
    domainExpiry: {
      ...check,
      registeredDomain: domain,
      ...(days !== undefined && { expiresAt: inDays(days), daysLeft: days }),
    },
    ssl: check,
    dns: { ...check, addresses: [], nameservers: [] },
    web: check,
  };
  return { id: domain, site, label, note: '', ...(status && { result }) };
}

const sites = [
  entry('b.com', 'green', 200, 'Zed'),
  entry('new.com'),
  entry('a.com', 'red', 3, 'Anand Stores'),
  entry('d.com', 'grey'),
  entry('c.com', 'yellow', 20),
];
const names = (list: TrackedSite[]) => list.map((item) => item.site.domain);

describe('the table', () => {
  it('counts sites per colour', () => {
    expect(countByStatus(sites)).toEqual({ all: 5, red: 1, yellow: 1, green: 1, grey: 1 });
  });

  it('filters by colour and searches domain and client', () => {
    expect(names(filterSites(sites, 'red', ''))).toEqual(['a.com']);
    expect(names(filterSites(sites, 'all', ' ANAND '))).toEqual(['a.com']);
    expect(names(filterSites(sites, 'green', 'anand'))).toEqual([]);
  });

  it('sorts the worst first, and unchecked sites last', () => {
    expect(names(sortSites(sites, { column: 'status', descending: false }))).toEqual([
      'a.com',
      'c.com',
      'd.com',
      'b.com',
      'new.com',
    ]);
  });

  it('keeps missing dates last in both directions', () => {
    expect(names(sortSites(sites, { column: 'expiry', descending: false }))).toEqual([
      'a.com',
      'c.com',
      'b.com',
      'd.com',
      'new.com',
    ]);
    expect(names(sortSites(sites, { column: 'expiry', descending: true }))).toEqual([
      'b.com',
      'c.com',
      'a.com',
      'd.com',
      'new.com',
    ]);
  });

  it('writes days in plain words', () => {
    expect([12, 1, 0, -3].map(formatDays)).toEqual(['12 days', '1 day', '0 days', '3 days ago']);
  });
});
