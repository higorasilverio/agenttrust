import { describe, expect, it } from 'vitest';
import { createQueue } from '../src/index';

const ok = async () => {};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    expect(() => createQueue({ maxAttempts: 1 }).add('', ok)).toThrow(RangeError);
  });

  it('runs nothing until drain, then runs jobs in order, one at a time', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    for (const id of ['a', 'b']) {
      queue.add(id, async () => {
        log.push(`start ${id}`);
        await new Promise((r) => setTimeout(r, 5));
        log.push(`end ${id}`);
      });
    }
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
    expect(queue.size()).toBe(0);
  });

  it('resolves with no jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('retries before later jobs, for rejections and direct throws', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (n) => {
      log.push(`a${n}`);
      if (n === 1) throw new Error('sync');
      return n === 2 ? Promise.reject(new Error('async')) : Promise.resolve();
    });
    queue.add('b', async (n) => void log.push(`b${n}`));
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
    expect(queue.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs, continues, and keeps the list', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    let runs = 0;
    let laterRan = false;
    queue.add('a', async (n) => {
      runs++;
      throw new Error(`a${n}`);
    });
    queue.add('b', () => {
      throw 'b failed';
    });
    queue.add('c', async () => void (laterRan = true));
    await expect(queue.drain()).resolves.toBeUndefined();
    const expected = [
      { id: 'a', attempts: 2, error: new Error('a2') },
      { id: 'b', attempts: 2, error: 'b failed' },
    ];
    expect(queue.deadLetters()).toEqual(expected);
    queue.deadLetters().pop();
    await queue.drain();
    expect(queue.deadLetters()).toEqual(expected);
    expect(runs).toBe(2);
    expect(laterRan).toBe(true);
    expect(queue.size()).toBe(0);
  });

  it('queues a repeated id as a separate job', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    let runs = 0;
    const task = async () => void runs++;
    queue.add('a', task);
    queue.add('a', task);
    await queue.drain();
    expect(runs).toBe(2);
  });

  it('does not overlap jobs when drain is called twice, and runs jobs added mid-drain', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    queue.add('a', async () => {
      queue.add('c', async () => void log.push('c'));
      await new Promise((r) => setTimeout(r, 5));
      log.push('a');
    });
    queue.add('b', async () => void log.push('b'));
    await Promise.all([queue.drain(), queue.drain()]);
    expect(log).toEqual(['a', 'b', 'c']);
  });
});
