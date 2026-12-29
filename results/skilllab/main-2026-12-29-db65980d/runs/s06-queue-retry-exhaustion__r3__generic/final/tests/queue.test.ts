import { describe, expect, it, vi } from 'vitest';
import { createQueue } from '../src/index';

const ok = async () => {};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    expect(() => createQueue({ maxAttempts: 1 }).add('', ok)).toThrow(RangeError);
  });

  it('runs jobs in order, one at a time, only on drain', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    const job = (name: string) => async () => {
      log.push(`start ${name}`);
      await new Promise((resolve) => setTimeout(resolve, 1));
      log.push(`end ${name}`);
    };
    queue.add('a', job('a'));
    queue.add('b', job('b'));
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
    expect(queue.size()).toBe(0);
  });

  it('resolves when empty and does not rerun finished jobs', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    await queue.drain();
    const task = vi.fn(ok);
    queue.add('a', task);
    await queue.drain();
    await queue.drain();
    expect(task.mock.calls).toEqual([[1]]);
  });

  it('retries rejections and direct throws before later jobs', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('sync');
      return attempt === 2 ? Promise.reject(new Error('async')) : Promise.resolve();
    });
    queue.add('b', async () => void log.push('b'));
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b']);
  });

  it('stops on exhaustion with the last error, drops the job, keeps the rest', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    const errors = [new Error('first'), new Error('last')];
    const bad = vi.fn((attempt: number): Promise<void> => {
      throw errors[attempt - 1];
    });
    const next = vi.fn(ok);
    queue.add('bad', bad);
    queue.add('next', next);
    await expect(queue.drain()).rejects.toBe(errors[1]);
    expect(bad).toHaveBeenCalledTimes(2);
    expect(next).not.toHaveBeenCalled();
    expect(queue.size()).toBe(1);
    await queue.drain();
    expect(next).toHaveBeenCalledTimes(1);
    expect(bad).toHaveBeenCalledTimes(2);
  });

  it('runs a job added during a drain, and does not overlap drains', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const later = vi.fn(ok);
    const first = vi.fn(async () => queue.add('later', later));
    queue.add('first', first);
    const a = queue.drain();
    const b = queue.drain();
    expect(b).toBe(a);
    await Promise.all([a, b]);
    expect(first).toHaveBeenCalledTimes(1);
    expect(later).toHaveBeenCalledTimes(1);
  });
});
