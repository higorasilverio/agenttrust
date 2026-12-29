import { describe, expect, it } from 'vitest';
import { createQueue, type Task } from '../src/index';

function job(log: string[], name: string, failures = 0): Task {
  return async (attempt) => {
    log.push(`${name}${attempt}`);
    if (attempt <= failures) throw new Error(`${name} failed ${attempt}`);
  };
}

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const queue = createQueue({ maxAttempts: 1 });
    expect(() => queue.add('', async () => {})).toThrow(RangeError);
    expect(queue.size()).toBe(0);
  });

  it('resolves when there are no waiting jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('runs jobs in order, only on drain, and only once on success', async () => {
    const log: string[] = [];
    const queue = createQueue({ maxAttempts: 3 });
    queue.add('a', job(log, 'a'));
    queue.add('b', job(log, 'b'));
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a1', 'b1']);
    expect(queue.size()).toBe(0);
  });

  it('retries before starting later jobs', async () => {
    const log: string[] = [];
    const queue = createQueue({ maxAttempts: 3 });
    queue.add('a', job(log, 'a', 2));
    queue.add('b', job(log, 'b'));
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it('retries a direct throw', async () => {
    const attempts: number[] = [];
    const queue = createQueue({ maxAttempts: 2 });
    queue.add('a', (attempt) => {
      attempts.push(attempt);
      if (attempt === 1) throw new Error('sync');
      return Promise.resolve();
    });
    await queue.drain();
    expect(attempts).toEqual([1, 2]);
  });

  it('drops an exhausted job, rejects with the last error and keeps later jobs', async () => {
    const log: string[] = [];
    const errors = [new Error('first'), new Error('last')];
    const queue = createQueue({ maxAttempts: 2 });
    queue.add('a', async (attempt) => {
      log.push(`a${attempt}`);
      throw errors[attempt - 1];
    });
    queue.add('b', job(log, 'b'));
    await expect(queue.drain()).rejects.toBe(errors[1]);
    expect(log).toEqual(['a1', 'a2']);
    expect(queue.size()).toBe(1);
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'b1']);
    expect(queue.size()).toBe(0);
  });

  it('runs a job added during a drain in that drain', async () => {
    const log: string[] = [];
    const queue = createQueue({ maxAttempts: 1 });
    queue.add('a', async () => queue.add('b', job(log, 'b')));
    await queue.drain();
    expect(log).toEqual(['b1']);
  });

  it('does not overlap jobs when drain is called again', async () => {
    const log: string[] = [];
    const queue = createQueue({ maxAttempts: 1 });
    let release = () => {};
    queue.add('a', () => new Promise<void>((resolve) => (release = resolve)));
    queue.add('b', job(log, 'b'));
    const first = queue.drain();
    const second = queue.drain();
    await Promise.resolve();
    expect(log).toEqual([]);
    expect(queue.size()).toBe(1);
    release();
    await Promise.all([first, second]);
    expect(log).toEqual(['b1']);
  });

  it('treats a repeated id as a separate job', async () => {
    const log: string[] = [];
    const queue = createQueue({ maxAttempts: 1 });
    queue.add('a', job(log, 'x'));
    queue.add('a', job(log, 'y'));
    await queue.drain();
    expect(log).toEqual(['x1', 'y1']);
  });
});
