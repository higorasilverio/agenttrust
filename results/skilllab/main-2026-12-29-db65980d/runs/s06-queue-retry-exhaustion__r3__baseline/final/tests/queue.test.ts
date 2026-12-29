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

  it('resolves with no waiting jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('runs jobs only on drain, one at a time, in order, and only once', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    const job = (name: string): Task => async () => {
      log.push(`start ${name}`);
      await new Promise((resolve) => setTimeout(resolve, 1));
      log.push(`end ${name}`);
    };
    queue.add('a', job('a'));
    queue.add('b', job('b'));
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);

    await queue.drain();
    await queue.drain();

    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
    expect(queue.size()).toBe(0);
  });

  it.each([
    ['rejects', () => Promise.reject(new Error('hiccup'))],
    ['throws directly', (): Promise<void> => { throw new Error('hiccup'); }],
  ])('retries before later jobs when the task %s', async (_name, fail) => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (attempt) => {
      log.push(`a${attempt}`);
      return attempt < 3 ? fail() : Promise.resolve();
    });
    queue.add('b', async () => { log.push('b'); });

    await queue.drain();

    expect(log).toEqual(['a1', 'a2', 'a3', 'b']);
  });

  it.each([1, 3])('stops after %s failed attempts and keeps later jobs', async (maxAttempts) => {
    const queue = createQueue({ maxAttempts });
    const errors: Error[] = [];
    const failing = vi.fn<Task>(async (attempt) => {
      errors.push(new Error(`attempt ${attempt}`));
      throw errors.at(-1);
    });
    const later = ok();
    queue.add('a', failing);
    queue.add('b', later);

    const error = await queue.drain().catch((e: unknown) => e);

    expect(error).toBe(errors[maxAttempts - 1]);
    expect(failing).toHaveBeenCalledTimes(maxAttempts);
    expect(later).not.toHaveBeenCalled();
    expect(queue.size()).toBe(1);

    await queue.drain();

    expect(failing).toHaveBeenCalledTimes(maxAttempts);
    expect(later).toHaveBeenCalledTimes(1);
    expect(queue.size()).toBe(0);
  });

  it('shares a running drain, including jobs added during it', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const added = ok();
    let inner: Promise<void> | undefined;
    queue.add('a', async () => {
      queue.add('b', added);
      inner = queue.drain();
    });

    const outer = queue.drain();
    expect(queue.drain()).toBe(outer);
    await outer;

    expect(inner).toBe(outer);
    expect(added).toHaveBeenCalledTimes(1);
  });
});
