import { describe, expect, it } from 'vitest';
import { createQueue, type Task } from '../src/index';

const pause = () => new Promise<void>((resolve) => setTimeout(resolve, 1));

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const queue = createQueue({ maxAttempts: 1 });
    expect(() => queue.add('', async () => {})).toThrow(RangeError);
    expect(queue.size()).toBe(0);
  });

  it('runs jobs in order, one at a time, only on drain', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    const job = (name: string): Task => async (attempt) => {
      log.push(`${name} start ${attempt}`);
      await pause();
      log.push(`${name} end`);
    };
    queue.add('a', job('a'));
    queue.add('b', job('b'));
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    expect(log).toEqual(['a start 1', 'a end', 'b start 1', 'b end']);
    expect(queue.size()).toBe(0);
    await queue.drain();
    expect(log).toHaveLength(4);
  });

  it('retries rejections and direct throws before the next job', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (attempt) => {
      log.push(`a${attempt}`);
      if (attempt === 1) throw new Error('sync');
      if (attempt === 2) return Promise.reject(new Error('async'));
      return Promise.resolve();
    });
    queue.add('b', async () => {
      log.push('b');
    });
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b']);
  });

  it('drops an exhausted job, rejects with its last error and keeps later jobs', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    const errors = [new Error('first'), new Error('last')];
    const log: string[] = [];
    queue.add('a', async (attempt) => {
      log.push(`a${attempt}`);
      throw errors[attempt - 1];
    });
    queue.add('b', async () => {
      log.push('b');
    });
    await expect(queue.drain()).rejects.toBe(errors[1]);
    expect(log).toEqual(['a1', 'a2']);
    expect(queue.size()).toBe(1);
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'b']);
    expect(queue.size()).toBe(0);
  });

  it('does not run jobs in parallel when drain is called twice', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    for (const name of ['a', 'b']) {
      queue.add(name, async () => {
        log.push(`${name} start`);
        await pause();
        log.push(`${name} end`);
      });
    }
    await Promise.all([queue.drain(), queue.drain()]);
    expect(log).toEqual(['a start', 'a end', 'b start', 'b end']);
  });
});
