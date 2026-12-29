import { describe, expect, it, vi } from 'vitest';
import { createQueue } from '../src/index';

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    expect(() => createQueue({ maxAttempts: 1 }).add('', async () => {})).toThrow(RangeError);
  });

  it('runs nothing until drain, then runs jobs once each in order', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', async () => { log.push('a'); });
    queue.add('b', async () => { log.push('b'); });
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a', 'b']);
    expect(queue.size()).toBe(0);
  });

  it('resolves with no jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('retries rejections and direct throws before later jobs', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('sync');
      if (attempt === 2) return Promise.reject(new Error('async'));
      return Promise.resolve();
    });
    queue.add('b', async (attempt) => { log.push(`b${attempt}`); });
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it.each(['rejects', 'throws'])(
    'drops an exhausted job that %s, stops, and keeps later jobs',
    async (kind) => {
      const queue = createQueue({ maxAttempts: 2 });
      const errors = [new Error('first'), new Error('last')];
      const failing = vi.fn((attempt: number): Promise<void> => {
        if (kind === 'throws') throw errors[attempt - 1];
        return Promise.reject(errors[attempt - 1]);
      });
      const later = vi.fn(async () => {});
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
    },
  );

  it('does not run jobs in parallel when drain is called twice', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    let running = 0;
    let peak = 0;
    const task = async () => {
      peak = Math.max(peak, ++running);
      await Promise.resolve();
      running--;
    };
    queue.add('a', task);
    queue.add('b', task);
    await Promise.all([queue.drain(), queue.drain()]);
    expect(peak).toBe(1);
  });
});
