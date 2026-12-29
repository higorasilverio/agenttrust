import { describe, expect, it } from 'vitest';
import { createQueue } from '../src/index';

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const queue = createQueue({ maxAttempts: 1 });
    expect(() => queue.add('', async () => {})).toThrow(RangeError);
    expect(queue.size()).toBe(0);
  });

  it('runs jobs in order, only on drain, and only once', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', async () => void log.push('a'));
    queue.add('b', async () => void log.push('b'));
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a', 'b']);
    expect(queue.size()).toBe(0);
  });

  it('retries rejections and direct throws before the next job', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('thrown');
      if (attempt === 2) return Promise.reject(new Error('rejected'));
      return Promise.resolve();
    });
    queue.add('b', async (attempt) => void log.push(`b${attempt}`));
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
    expect(queue.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs with the last error and carries on', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    let calls = 0;
    let laterRan = false;
    queue.add('a', (attempt) => {
      calls++;
      throw `error ${attempt}`;
    });
    queue.add('b', async () => void (laterRan = true));
    queue.add('c', () => Promise.reject('last'));
    await expect(queue.drain()).resolves.toBeUndefined();
    const expected = [
      { id: 'a', attempts: 2, error: 'error 2' },
      { id: 'c', attempts: 2, error: 'last' },
    ];
    expect(queue.deadLetters()).toEqual(expected);
    expect(queue.size()).toBe(0);
    expect(laterRan).toBe(true);

    queue.deadLetters().pop();
    await queue.drain();
    expect(queue.deadLetters()).toEqual(expected);
    expect(calls).toBe(2);
  });

  it('never overlaps jobs across drain calls and runs jobs added meanwhile', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    queue.add('a', async () => {
      log.push('a start');
      queue.add('c', async () => void log.push('c'));
      void queue.drain();
      await Promise.resolve();
      log.push('a end');
    });
    queue.add('b', async () => void log.push('b'));
    await Promise.all([queue.drain(), queue.drain()]);
    expect(log).toEqual(['a start', 'a end', 'b', 'c']);
  });
});
