import { describe, expect, it, vi } from 'vitest';
import { createQueue, type Task } from '../src/index';

const ok = () => vi.fn<Task>(async () => {});

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const q = createQueue({ maxAttempts: 1 });
    expect(() => q.add('', ok())).toThrow(RangeError);
    expect(q.size()).toBe(0);
  });

  it('resolves when there are no jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('runs jobs in order, only on drain, and only once', async () => {
    const q = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    q.add('a', async () => {
      log.push('a');
    });
    q.add('b', async () => {
      log.push('b');
    });
    expect(log).toEqual([]);
    expect(q.size()).toBe(2);
    await q.drain();
    await q.drain();
    expect(log).toEqual(['a', 'b']);
    expect(q.size()).toBe(0);
  });

  it('retries rejections and direct throws before later jobs', async () => {
    const q = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    q.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('thrown');
      if (attempt === 2) return Promise.reject(new Error('rejected'));
      return Promise.resolve();
    });
    q.add('b', async (attempt) => {
      log.push(`b${attempt}`);
    });
    await q.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it('drops an exhausted job, rejects with the last error, and keeps later jobs', async () => {
    const q = createQueue({ maxAttempts: 2 });
    const errors = [new Error('first'), new Error('last')];
    const bad = vi.fn<Task>(async (attempt) => {
      throw errors[attempt - 1];
    });
    const later = ok();
    q.add('bad', bad);
    q.add('later', later);

    await expect(q.drain()).rejects.toBe(errors[1]);
    expect(bad).toHaveBeenCalledTimes(2);
    expect(later).not.toHaveBeenCalled();
    expect(q.size()).toBe(1);

    await q.drain();
    expect(bad).toHaveBeenCalledTimes(2);
    expect(later).toHaveBeenCalledTimes(1);
    expect(q.size()).toBe(0);
  });

  it('does not run jobs side by side when drain calls overlap', async () => {
    const q = createQueue({ maxAttempts: 1 });
    const a = ok();
    const b = ok();
    q.add('a', a);
    q.add('b', b);
    const first = q.drain();
    const second = q.drain();
    await Promise.all([first, second]);
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
  });
});
