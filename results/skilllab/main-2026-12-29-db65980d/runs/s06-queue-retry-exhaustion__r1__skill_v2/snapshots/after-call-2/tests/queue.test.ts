import { describe, expect, it } from 'vitest';
import { createQueue, type Task } from '../src/index';

const ok: Task = async () => {};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    expect(() => createQueue({ maxAttempts: 1 }).add('', ok)).toThrow(RangeError);
  });

  it('runs nothing until drain, then runs in order, one at a time', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    for (const id of ['a', 'b']) {
      queue.add(id, async () => {
        log.push(`start ${id}`);
        await new Promise((resolve) => setTimeout(resolve, 5));
        log.push(`end ${id}`);
      });
    }
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
    expect(queue.size()).toBe(0);
  });

  it('resolves with no waiting jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('retries rejections and direct throws before later jobs, and runs success once', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('thrown');
      if (attempt === 2) return Promise.reject(new Error('rejected'));
      return Promise.resolve();
    });
    queue.add('b', async (attempt) => {
      log.push(`b${attempt}`);
    });
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
    expect(queue.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs, oldest first, and continues', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    let runs = 0;
    let later = false;
    queue.add('x', async (attempt) => {
      runs++;
      throw new Error(`x${attempt}`);
    });
    queue.add('y', () => {
      throw 'boom';
    });
    queue.add('z', async () => {
      later = true;
    });
    await expect(queue.drain()).resolves.toBeUndefined();
    const expected = [
      { id: 'x', attempts: 2, error: new Error('x2') },
      { id: 'y', attempts: 2, error: 'boom' },
    ];
    expect(later).toBe(true);
    expect(queue.size()).toBe(0);
    expect(queue.deadLetters()).toEqual(expected);
    queue.deadLetters().pop();
    await queue.drain();
    expect(queue.deadLetters()).toEqual(expected);
    expect(runs).toBe(2);
  });

  it('does not overlap jobs when drain is called twice, and runs jobs added mid-drain', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    queue.add('a', async () => {
      queue.add('b', async () => {
        log.push('b');
      });
      await new Promise((resolve) => setTimeout(resolve, 5));
      log.push('a');
    });
    await Promise.all([queue.drain(), queue.drain()]);
    expect(log).toEqual(['a', 'b']);
  });
});
