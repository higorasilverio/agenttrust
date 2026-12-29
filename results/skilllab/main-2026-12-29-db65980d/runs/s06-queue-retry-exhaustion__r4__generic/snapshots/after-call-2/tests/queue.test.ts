import { describe, expect, it, vi } from 'vitest';
import { createQueue, type Task } from '../src/index';

const ok = () => vi.fn<Task>(async () => {});

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const queue = createQueue({ maxAttempts: 1 });
    expect(() => queue.add('', ok())).toThrow(RangeError);
    expect(queue.size()).toBe(0);
  });

  it('runs jobs once, in order, only on drain', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      log.push('a');
    });
    queue.add('b', async () => {
      log.push('b');
    });
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a', 'b']);
    expect(queue.size()).toBe(0);
  });

  it('resolves when empty and still works afterwards', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    await queue.drain();
    const task = ok();
    queue.add('a', task);
    await queue.drain();
    expect(task).toHaveBeenCalledTimes(1);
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
    queue.add('b', async (attempt) => {
      log.push(`b${attempt}`);
    });
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it.each([1, 3])('stops after %s failed attempts and keeps later jobs', async (maxAttempts) => {
    const queue = createQueue({ maxAttempts });
    const errors: Error[] = [];
    const failing = vi.fn<Task>((attempt) => {
      const error = new Error(`fail ${attempt}`);
      errors.push(error);
      throw error;
    });
    const later = ok();
    queue.add('a', failing);
    queue.add('b', later);
    await expect(queue.drain()).rejects.toThrow(`fail ${maxAttempts}`);
    expect(errors).toHaveLength(maxAttempts);
    expect(later).not.toHaveBeenCalled();
    expect(queue.size()).toBe(1);
    await queue.drain();
    expect(later).toHaveBeenCalledTimes(1);
    expect(failing).toHaveBeenCalledTimes(maxAttempts);
  });

  it('rejects with the very error of the last attempt', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    const last = new Error('last');
    queue.add('a', (attempt) => Promise.reject(attempt === 2 ? last : new Error('first')));
    await expect(queue.drain()).rejects.toBe(last);
    expect(queue.size()).toBe(0);
  });

  it('shares one run between overlapping drains, including jobs added meanwhile', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const added = ok();
    let second: Promise<void> | undefined;
    const first = vi.fn<Task>(async () => {
      queue.add('same', added);
      second = queue.drain();
    });
    queue.add('same', first);
    const run = queue.drain();
    await run;
    expect(second).toBe(run);
    expect(first).toHaveBeenCalledTimes(1);
    expect(added).toHaveBeenCalledTimes(1);
  });
});
