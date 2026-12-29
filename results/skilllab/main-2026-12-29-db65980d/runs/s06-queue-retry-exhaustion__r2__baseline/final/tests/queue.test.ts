import { describe, expect, it, vi } from 'vitest';
import { createQueue } from '../src/index';

const ok = async () => {};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const queue = createQueue({ maxAttempts: 1 });
    expect(() => queue.add('', ok)).toThrow(RangeError);
    expect(queue.size()).toBe(0);
  });

  it('runs nothing until drain, then runs jobs once, in order', async () => {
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
      if (attempt === 1) throw new Error('sync');
      if (attempt === 2) return Promise.reject(new Error('async'));
      return Promise.resolve();
    });
    queue.add('b', async (attempt) => void log.push(`b${attempt}`));
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it('drops an exhausted job, rejects with its last error and keeps later jobs', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    const errors = [new Error('first'), new Error('last')];
    const failing = vi.fn(async (attempt: number) => {
      throw errors[attempt - 1];
    });
    const later = vi.fn(ok);
    queue.add('a', failing);
    queue.add('b', later);

    await expect(queue.drain()).rejects.toBe(errors[1]);
    expect(failing).toHaveBeenCalledTimes(2);
    expect(later).not.toHaveBeenCalled();
    expect(queue.size()).toBe(1);

    await queue.drain();
    expect(failing).toHaveBeenCalledTimes(2);
    expect(later).toHaveBeenCalledTimes(1);
    expect(queue.size()).toBe(0);
  });

  it('does not run jobs in parallel when drain is called again', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    let active = 0;
    let peak = 0;
    const task = async () => {
      peak = Math.max(peak, ++active);
      await Promise.resolve();
      active--;
    };
    queue.add('a', task);
    queue.add('b', task);
    await Promise.all([queue.drain(), queue.drain()]);
    expect(peak).toBe(1);
  });
});
