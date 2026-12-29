import { describe, expect, it, vi } from 'vitest';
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

  it('retries rejections and direct throws before later jobs', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('direct');
      return attempt === 2 ? Promise.reject(new Error('async')) : Promise.resolve();
    });
    queue.add('b', async () => void log.push('b'));
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b']);
    expect(queue.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs, continues, and keeps the list', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    const first = new Error('first');
    const last = new Error('last');
    const a = vi.fn((attempt: number) => Promise.reject(attempt === 1 ? first : last));
    const b = vi.fn(async () => {});
    queue.add('a', a);
    queue.add('b', b);
    queue.add('c', () => Promise.reject('c failed'));
    await expect(queue.drain()).resolves.toBeUndefined();

    const expected = [
      { id: 'a', attempts: 2, error: last },
      { id: 'c', attempts: 2, error: 'c failed' },
    ];
    expect(queue.deadLetters()).toEqual(expected);
    expect(queue.size()).toBe(0);
    await queue.drain();
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(1);
    expect(queue.deadLetters()).toEqual(expected);
  });

  it('does not overlap jobs when drain is called during a run', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    const job = (name: string) => async () => {
      log.push(`start ${name}`);
      await Promise.resolve();
      log.push(`end ${name}`);
    };
    queue.add('a', job('a'));
    queue.add('b', job('b'));
    await Promise.all([queue.drain(), queue.drain()]);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('can drain again after a job that threw directly', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    queue.add('a', () => {
      throw new Error('direct');
    });
    await queue.drain();
    const b = vi.fn(async () => {});
    queue.add('b', b);
    await queue.drain();
    expect(b).toHaveBeenCalledTimes(1);
  });
});
