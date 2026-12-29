import { describe, expect, it } from 'vitest';
import { createQueue, type Task } from '../src/index';

describe('createQueue', () => {
  it('rejects invalid maxAttempts', () => {
    for (const maxAttempts of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
    }
  });

  it('rejects an empty id', () => {
    const queue = createQueue({ maxAttempts: 1 });
    expect(() => queue.add('', async () => {})).toThrow(RangeError);
    expect(queue.size()).toBe(0);
  });

  it('runs jobs in order, only on drain, and only once', async () => {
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
      return attempt === 2 ? Promise.reject(new Error('async')) : Promise.resolve();
    });
    queue.add('b', async (attempt) => void log.push(`b${attempt}`));
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
    expect(queue.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs, oldest first, and continues', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    let runs = 0;
    let later = false;
    queue.add('a', (attempt) => {
      runs++;
      return Promise.reject(new Error(`fail ${attempt}`));
    });
    queue.add('b', () => Promise.reject('nope'));
    queue.add('c', async () => void (later = true));
    await expect(queue.drain()).resolves.toBeUndefined();
    expect(later).toBe(true);
    expect(queue.size()).toBe(0);
    const expected = [
      { id: 'a', attempts: 2, error: new Error('fail 2') },
      { id: 'b', attempts: 2, error: 'nope' },
    ];
    expect(queue.deadLetters()).toEqual(expected);
    queue.deadLetters().pop();
    await queue.drain();
    expect(queue.deadLetters()).toEqual(expected);
    expect(runs).toBe(2);
  });

  it('does not run jobs side by side when drain calls overlap', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    const task = (name: string): Task => async () => {
      log.push(`start ${name}`);
      await Promise.resolve();
      log.push(`end ${name}`);
    };
    queue.add('a', task('a'));
    queue.add('b', task('b'));
    await Promise.all([queue.drain(), queue.drain()]);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });

  it('runs jobs added after an empty drain', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    await queue.drain();
    let ran = false;
    queue.add('a', async () => void (ran = true));
    await queue.drain();
    expect(ran).toBe(true);
  });
});
