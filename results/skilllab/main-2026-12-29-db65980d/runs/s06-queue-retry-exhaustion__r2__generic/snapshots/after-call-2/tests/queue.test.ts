import { describe, expect, it, vi } from 'vitest';
import { createQueue, type Task } from '../src/index';

const queue = (maxAttempts = 3) => createQueue({ maxAttempts });

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (n) => {
    expect(() => queue(n)).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const q = queue();
    expect(() => q.add('', async () => {})).toThrow(RangeError);
    expect(q.size()).toBe(0);
  });

  it('resolves with no waiting jobs', async () => {
    await expect(queue().drain()).resolves.toBeUndefined();
  });

  it('runs nothing before drain, then runs jobs once each in order', async () => {
    const q = queue();
    const log: string[] = [];
    q.add('a', async () => {
      await new Promise((r) => setTimeout(r, 5));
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
    const q = queue();
    const log: string[] = [];
    q.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('sync');
      if (attempt === 2) return Promise.reject(new Error('async'));
      return Promise.resolve();
    });
    q.add('b', async (attempt) => {
      log.push(`b${attempt}`);
    });
    await q.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it('drops an exhausted job, rejects with the last error, keeps later jobs', async () => {
    const q = queue(2);
    const errors = [new Error('first'), new Error('last')];
    const bad = vi.fn<Task>((attempt) => Promise.reject(errors[attempt - 1]));
    const next = vi.fn<Task>(async () => {});
    q.add('bad', bad);
    q.add('next', next);
    await expect(q.drain()).rejects.toBe(errors[1]);
    expect(bad).toHaveBeenCalledTimes(2);
    expect(next).not.toHaveBeenCalled();
    expect(q.size()).toBe(1);
    await q.drain();
    expect(bad).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('shares a running drain, which also runs jobs added meanwhile', async () => {
    const q = queue();
    const log: string[] = [];
    let second: Promise<void> | undefined;
    q.add('a', async () => {
      q.add('b', async () => {
        log.push('b');
      });
      second = q.drain();
      log.push('a');
    });
    const first = q.drain();
    await first;
    expect(second).toBe(first);
    expect(log).toEqual(['a', 'b']);
  });
});
