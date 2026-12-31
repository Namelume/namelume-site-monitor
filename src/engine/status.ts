import type { Status } from './types.ts';

export const RED_DAYS = 7;
export const YELLOW_DAYS = 30;

/** Whole days between two moments, counted on the user's own calendar. Negative = in the past. */
export function daysBetween(from: Date, to: Date): number {
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(to) - day(from)) / 86_400_000);
}

export function statusForDaysLeft(days: number): Status {
  if (days <= RED_DAYS) return 'red';
  if (days <= YELLOW_DAYS) return 'yellow';
  return 'green';
}

/** "ends in 12 days", "ends today", "ended 3 days ago". */
export function describeEnd(expiresAt: Date, now: Date, ends: string, ended: string): string {
  const days = daysBetween(now, expiresAt);
  const count = Math.abs(days) === 1 ? '1 day' : `${Math.abs(days)} days`;
  if (days > 0) return `${ends} in ${count}`;
  if (days < 0) return `${ended} ${count} ago`;
  return expiresAt <= now ? `${ended} today` : `${ends} today`;
}

const ORDER: Status[] = ['red', 'yellow', 'grey', 'green'];

/** The worst check wins. Grey beats green, so a failed check is never hidden behind green. */
export function worstStatus(statuses: Status[]): Status {
  return ORDER.find((status) => statuses.includes(status)) ?? 'grey';
}
