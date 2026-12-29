import { describe, expect, it } from 'vitest';
import { createQueue } from '../src/index';

/** A task that fails its first `failures` attempts and logs each call. */
const flaky = (log: string[], name: string, failures = 0) => async (attempt: number) => {
  log.push(`${name}${attempt}`);
  if (attempt <= failures) throw new Error(`${name} failed ${attempt}`);
};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    expect(() => createQueue({ maxAttempts: 1 }).add('', async () => {})).toThrow(RangeError);
  });

  it('runs nothing until drain, then runs in order, once each', async () => {
    const log: string[] = [];
    const q = createQueue({ maxAttempts: 3 });
    q.add('a', flaky(log, 'a'));
    q.add('b', flaky(log, 'b'));
    expect(log).toEqual([]);
    expect(q.size()).toBe(2);
    await q.drain();
    await q.drain();
    expect(log).toEqual(['a1', 'b1']);
    expect(q.size()).toBe(0);
  });

  it('resolves with no jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('retries before the next job', async () => {
    const log: string[] = [];
    const q = createQueue({ maxAttempts: 3 });
    q.add('a', flaky(log, 'a', 2));
    q.add('b', flaky(log, 'b'));
    await q.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
    expect(q.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs, oldest first, and keeps going', async () => {
    const log: string[] = [];
    const q = createQueue({ maxAttempts: 2 });
    q.add('a', flaky(log, 'a', 2));
    q.add('b', (attempt) => {
      throw `sync ${attempt}`;
    });
    q.add('c', flaky(log, 'c'));
    await expect(q.drain()).resolves.toBeUndefined();
    const expected = [
      { id: 'a', attempts: 2, error: new Error('a failed 2') },
      { id: 'b', attempts: 2, error: 'sync 2' },
    ];
    expect(log).toEqual(['a1', 'a2', 'c1']);
    expect(q.size()).toBe(0);
    expect(q.deadLetters()).toEqual(expected);
    q.deadLetters().pop();
    await q.drain();
    expect(q.deadLetters()).toEqual(expected);
    expect(log).toEqual(['a1', 'a2', 'c1']);
  });

  it('does not overlap jobs when drain is called twice', async () => {
    const log: string[] = [];
    const q = createQueue({ maxAttempts: 1 });
    for (const id of ['a', 'b']) {
      q.add(id, async () => {
        log.push(`start ${id}`);
        await Promise.resolve();
        log.push(`end ${id}`);
      });
    }
    await Promise.all([q.drain(), q.drain()]);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('runs a job added during a drain', async () => {
    const log: string[] = [];
    const q = createQueue({ maxAttempts: 1 });
    q.add('a', async () => q.add('b', flaky(log, 'b')));
    await q.drain();
    expect(log).toEqual(['b1']);
  });
});
