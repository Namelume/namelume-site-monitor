import type { TrackedSite } from '../app/api.ts';
import type { Status } from '../engine/types.ts';

export type Filter = 'all' | Status;
export type Column = 'status' | 'domain' | 'label' | 'expiry' | 'ssl' | 'dns' | 'web' | 'checked';
export interface Sort {
  column: Column;
  descending: boolean;
}

export const STATUS_WORDS: Record<Status, string> = {
  red: 'Act now',
  yellow: 'Act soon',
  green: 'All fine',
  grey: 'Could not check',
};

const SEVERITY: Record<Status, number> = { red: 0, yellow: 1, grey: 2, green: 3 };

export function countByStatus(sites: TrackedSite[]): Record<Filter, number> {
  const counts = { all: sites.length, red: 0, yellow: 0, green: 0, grey: 0 };
  for (const { result } of sites) if (result) counts[result.status]++;
  return counts;
}

export function filterSites(sites: TrackedSite[], filter: Filter, search: string): TrackedSite[] {
  const words = search.trim().toLowerCase();
  return sites.filter(
    ({ site, label, note, result }) =>
      (filter === 'all' || result?.status === filter) &&
      [site.host, label, note].some((text) => text.toLowerCase().includes(words)),
  );
}

/** The value a column is sorted by. Undefined means "nothing to show here". */
function sortValue(entry: TrackedSite, column: Column): string | number | undefined {
  const { site, label, result } = entry;
  switch (column) {
    case 'status':
      return result && SEVERITY[result.status];
    case 'domain':
      return site.domain;
    case 'label':
      return label || undefined;
    case 'expiry':
      return result?.domainExpiry.expiresAt?.getTime();
    case 'ssl':
      return result?.ssl.expiresAt?.getTime();
    case 'dns':
      return result && SEVERITY[result.dns.status];
    case 'web':
      // Problems first, then the slowest answers last.
      return result && SEVERITY[result.web.status] * 1e6 + (result.web.responseTimeMs ?? 0);
    case 'checked':
      return result?.checkedAt.getTime();
  }
}

/** Sorts by a column. Empty values always come last, and equal ones are sorted by domain. */
export function sortSites(sites: TrackedSite[], { column, descending }: Sort): TrackedSite[] {
  const compare = (a: string | number, b: string | number) =>
    typeof a === 'string' && typeof b === 'string' ? a.localeCompare(b) : Number(a) - Number(b);
  return [...sites].sort((first, second) => {
    const a = sortValue(first, column);
    const b = sortValue(second, column);
    const byDomain = first.site.domain.localeCompare(second.site.domain);
    if (a === undefined || b === undefined) {
      if (a === b) return byDomain;
      return a === undefined ? 1 : -1;
    }
    return (descending ? -compare(a, b) : compare(a, b)) || byDomain;
  });
}

export const formatDate = (date: Date): string =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function formatDays(days: number): string {
  const count = Math.abs(days) === 1 ? '1 day' : `${Math.abs(days)} days`;
  return days < 0 ? `${count} ago` : count;
}

export function formatChecked(date: Date, now: Date): string {
  const time = date.toLocaleTimeString('en-GB', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return date.toDateString() === now.toDateString()
    ? `Today, ${time}`
    : `${formatDate(date)}, ${time}`;
}

export const formatSeconds = (ms: number): string => `${(ms / 1000).toFixed(2)} s`;
