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

  it('runs nothing until drain, then runs jobs in order, one at a time', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    const job = (name: string) => async () => {
      log.push(`${name} start`);
      await new Promise((r) => setTimeout(r, 1));
      log.push(`${name} end`);
    };
    queue.add('a', job('a'));
    queue.add('b', job('b'));
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    expect(log).toEqual(['a start', 'a end', 'b start', 'b end']);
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
      if (attempt === 1) throw new Error('direct');
      if (attempt === 2) return Promise.reject(new Error('rejected'));
      return Promise.resolve();
    });
    queue.add('b', async () => {
      log.push('b');
    });
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b']);
  });

  it.each([
    ['rejects', (error: Error): Promise<void> => Promise.reject(error)],
    [
      'throws directly',
      (error: Error): Promise<void> => {
        throw error;
      },
    ],
  ])('drops an exhausted job and stops when it %s', async (_, fail) => {
    const queue = createQueue({ maxAttempts: 2 });
    const errors = [new Error('first'), new Error('last')];
    const bad = vi.fn((attempt: number) => fail(errors[attempt - 1]));
    const later = vi.fn(ok);
    queue.add('bad', bad);
    queue.add('later', later);

    await expect(queue.drain()).rejects.toBe(errors[1]);
    expect(bad).toHaveBeenCalledTimes(2);
    expect(later).not.toHaveBeenCalled();
    expect(queue.size()).toBe(1);

    await queue.drain();
    expect(bad).toHaveBeenCalledTimes(2);
    expect(later).toHaveBeenCalledTimes(1);
    expect(queue.size()).toBe(0);
  });

  it('does not run jobs side by side when drain is called twice', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const later = vi.fn(ok);
    let release!: () => void;
    queue.add('a', () => new Promise<void>((r) => (release = r)));
    queue.add('b', later);
    const first = queue.drain();
    const second = queue.drain();
    expect(later).not.toHaveBeenCalled();
    release();
    await Promise.all([first, second]);
    expect(later).toHaveBeenCalledTimes(1);
  });
});
