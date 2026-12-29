import { describe, expect, it } from 'vitest';
import { createQueue } from '../src/index';

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const q = createQueue({ maxAttempts: 1 });
    expect(() => q.add('', async () => {})).toThrow(RangeError);
    expect(q.size()).toBe(0);
  });

  it('runs jobs in order, only on drain, and only once', async () => {
    const q = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    q.add('a', async (n) => { log.push(`a${n}`); });
    q.add('b', async (n) => { log.push(`b${n}`); });
    expect(log).toEqual([]);
    expect(q.size()).toBe(2);
    await q.drain();
    await q.drain();
    expect(log).toEqual(['a1', 'b1']);
    expect(q.size()).toBe(0);
    expect(q.deadLetters()).toEqual([]);
  });

  it('retries rejections and direct throws before later jobs', async () => {
    const q = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    q.add('a', (n) => {
      log.push(`a${n}`);
      if (n === 1) throw new Error('sync');
      if (n === 2) return Promise.reject(new Error('async'));
      return Promise.resolve();
    });
    q.add('b', async () => { log.push('b'); });
    await q.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b']);
    expect(q.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs, oldest first, and carries on', async () => {
    const q = createQueue({ maxAttempts: 2 });
    let runs = 0;
    let later = false;
    q.add('x', async (n) => { runs++; throw new Error(`x${n}`); });
    q.add('y', () => { throw 'boom'; });
    q.add('z', async () => { later = true; });
    await expect(q.drain()).resolves.toBeUndefined();
    const expected = [
      { id: 'x', attempts: 2, error: new Error('x2') },
      { id: 'y', attempts: 2, error: 'boom' },
    ];
    expect(later).toBe(true);
    expect(q.deadLetters()).toEqual(expected);
    q.deadLetters().pop();
    await q.drain();
    expect(q.deadLetters()).toEqual(expected);
    expect(runs).toBe(2);
    expect(q.size()).toBe(0);
  });

  it('never overlaps jobs across drain calls, and runs jobs added mid-run', async () => {
    const q = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    const job = (name: string) => async () => {
      log.push(`start ${name}`);
      await new Promise<void>((resolve) => setTimeout(resolve, 5));
      log.push(`end ${name}`);
    };
    q.add('a', async () => {
      q.add('c', job('c'));
      void q.drain();
      await job('a')();
    });
    q.add('b', job('b'));
    await Promise.all([q.drain(), q.drain()]);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  });
});
