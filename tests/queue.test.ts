import { describe, expect, it } from 'vitest';
import { CheckQueue, MAX_AT_ONCE, PAUSE_MS } from '../src/app/queue.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setup() {
  const finish = new Map<string, () => void>();
  const started: string[] = [];
  const sleeps: number[] = [];
  let most = 0;
  const queue = new CheckQueue({
    run: (id) => {
      started.push(id);
      return new Promise((resolve) => {
        finish.set(id, () => {
          finish.delete(id);
          resolve();
        });
        most = Math.max(most, finish.size);
      });
    },
    sleep: (ms) => {
      sleeps.push(ms);
      return Promise.resolve();
    },
    onChange: () => undefined,
  });
  return { queue, finish, started, sleeps, most: () => most };
}

describe('checking a few sites at a time', () => {
  it('never runs more than 4 at once, and finishes all of them', async () => {
    const { queue, finish, started, sleeps, most } = setup();
    const ids = Array.from({ length: 11 }, (_, i) => `site${i}`);
    queue.add(ids);
    await settle();
    expect(started).toHaveLength(MAX_AT_ONCE);
    expect(MAX_AT_ONCE).toBe(4);
    while (finish.size > 0) {
      [...finish.values()][0]?.();
      await settle();
    }
    expect(started).toEqual(ids);
    expect(most()).toBe(4);
    expect(queue.busy()).toEqual({});
    expect(sleeps.every((ms) => ms === PAUSE_MS)).toBe(true);
    expect(sleeps).toHaveLength(11);
  });

  it('does not check the same site twice at the same time', async () => {
    const { queue, started } = setup();
    queue.add(['a', 'a']);
    queue.add(['a']);
    await settle();
    queue.add(['a']);
    await settle();
    expect(started).toEqual(['a']);
  });

  it('does not start a site that was removed while waiting', async () => {
    const { queue, finish, started } = setup();
    queue.add(['1', '2', '3', '4', '5']);
    await settle();
    queue.remove('5');
    finish.get('1')?.();
    await settle();
    expect(started).not.toContain('5');
  });

  it('continues after a check fails', async () => {
    const started: string[] = [];
    const queue = new CheckQueue({
      run: (id) => {
        started.push(id);
        return id === '1' ? Promise.reject(new Error('test')) : Promise.resolve();
      },
      sleep: () => Promise.resolve(),
      onChange: () => undefined,
    });
    queue.add(['1', '2']);
    await settle();
    expect(started).toEqual(['1', '2']);
    expect(queue.busy()).toEqual({});
  });
});
