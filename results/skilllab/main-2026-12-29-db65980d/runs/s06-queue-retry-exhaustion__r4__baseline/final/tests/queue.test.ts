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

  it('runs nothing until drain, then runs jobs in order, once each', async () => {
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
  });

  it('drops an exhausted job, rejects with the last error and keeps later jobs', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    const errors = [new Error('first'), new Error('last')];
    const log: string[] = [];
    queue.add('a', async (attempt) => {
      log.push(`a${attempt}`);
      throw errors[attempt - 1];
    });
    queue.add('b', async () => void log.push('b'));
    await expect(queue.drain()).rejects.toBe(errors[1]);
    expect(log).toEqual(['a1', 'a2']);
    expect(queue.size()).toBe(1);
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'b']);
    expect(queue.size()).toBe(0);
  });

  it('never runs two jobs at once when drain is called again', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    let inner: Promise<void> | undefined;
    queue.add('a', async () => {
      inner = queue.drain();
      await Promise.resolve();
      log.push('a');
    });
    queue.add('b', async () => void log.push('b'));
    await Promise.all([queue.drain(), queue.drain()]);
    await inner;
    expect(log).toEqual(['a', 'b']);
  });
});
