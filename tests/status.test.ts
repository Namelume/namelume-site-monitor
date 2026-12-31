import { describe, expect, it } from 'vitest';
import { daysBetween, statusForDaysLeft, worstStatus } from '../src/engine/status.ts';

describe('status rules', () => {
  it.each([
    [-1, 'red'],
    [0, 'red'],
    [7, 'red'],
    [8, 'yellow'],
    [30, 'yellow'],
    [31, 'green'],
  ] as const)('%i days left is %s', (days, status) => {
    expect(statusForDaysLeft(days)).toBe(status);
  });

  it('counts calendar days, not hours', () => {
    expect(daysBetween(new Date(2026, 0, 1, 23, 59), new Date(2026, 0, 2, 0, 1))).toBe(1);
    expect(daysBetween(new Date(2026, 0, 1, 0, 1), new Date(2026, 0, 1, 23, 59))).toBe(0);
  });

  it('lets the worst check win, and never hides a failed check behind green', () => {
    expect(worstStatus(['green', 'yellow', 'red', 'grey'])).toBe('red');
    expect(worstStatus(['green', 'yellow', 'grey'])).toBe('yellow');
    expect(worstStatus(['green', 'green', 'grey'])).toBe('grey');
    expect(worstStatus(['green', 'green'])).toBe('green');
  });
});
