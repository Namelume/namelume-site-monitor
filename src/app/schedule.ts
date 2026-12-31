import type { TrackedSite } from './api.ts';

const HOUR = 60 * 60 * 1000;
export const DAILY_MS = 24 * HOUR;
export const RETRY_MS = HOUR;

/** True when a site was never checked, or when its last check is too old. */
export function isDue({ result }: TrackedSite, now: Date): boolean {
  if (!result) return true;
  const age = now.getTime() - result.checkedAt.getTime();
  // The clock was set back, so the age cannot be trusted.
  if (age < 0) return true;
  // The site could not be reached at all, for example because this computer was offline.
  const noAnswer = result.web.status === 'grey' && result.web.statusCode === undefined;
  return age >= (noAnswer ? RETRY_MS : DAILY_MS);
}

/** The user's own calendar day, for example "2026-12-29". */
export const calendarDay = (date: Date): string =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
