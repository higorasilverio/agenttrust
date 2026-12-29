import { describe, expect, it } from 'vitest';
import { createQueue, type Task } from '../src/index';

const recorder = () => {
  const log: string[] = [];
  const task = (name: string, failures = 0): Task => async (attempt) => {
    log.push(`${name}${attempt}`);
    if (attempt <= failures) throw new Error(name);
  };
  return { log, task };
};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const q = createQueue({ maxAttempts: 1 });
    expect(() => q.add('', async () => {})).toThrow(RangeError);
    expect(q.size()).toBe(0);
  });

  it('runs nothing until drain, then runs jobs once in order', async () => {
    const { log, task } = recorder();
    const q = createQueue({ maxAttempts: 3 });
    q.add('a', task('a'));
    q.add('b', task('b'));
    expect(log).toEqual([]);
    expect(q.size()).toBe(2);
    await q.drain();
    await q.drain();
    expect(log).toEqual(['a1', 'b1']);
    expect(q.size()).toBe(0);
  });

  it('retries before later jobs', async () => {
    const { log, task } = recorder();
    const q = createQueue({ maxAttempts: 3 });
    q.add('a', task('a', 2));
    q.add('b', task('b'));
    await q.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
  });

  it('drops an exhausted job, stops, and rejects with the last error', async () => {
    const { log, task } = recorder();
    const errors = [new Error('first'), new Error('last')];
    const q = createQueue({ maxAttempts: 2 });
    q.add('a', (attempt) => {
      log.push(`a${attempt}`);
      throw errors[attempt - 1]; // throws directly
    });
    q.add('b', task('b'));
    await expect(q.drain()).rejects.toBe(errors[1]);
    expect(log).toEqual(['a1', 'a2']);
    expect(q.size()).toBe(1);
    await q.drain();
    expect(log).toEqual(['a1', 'a2', 'b1']);
  });

  it('does not run jobs in parallel when drain is called again', async () => {
    const { log, task } = recorder();
    const q = createQueue({ maxAttempts: 1 });
    q.add('a', async () => {
      await Promise.resolve();
      log.push('a done');
    });
    q.add('b', task('b'));
    await Promise.all([q.drain(), q.drain()]);
    expect(log).toEqual(['a done', 'b1']);
  });

  it('runs a job added during a drain', async () => {
    const { log, task } = recorder();
    const q = createQueue({ maxAttempts: 1 });
    q.add('a', async () => q.add('b', task('b')));
    await q.drain();
    expect(log).toEqual(['b1']);
  });

  it('keeps jobs that share an id as separate jobs', async () => {
    const { log, task } = recorder();
    const q = createQueue({ maxAttempts: 1 });
    q.add('a', task('x'));
    q.add('a', task('y'));
    await q.drain();
    expect(log).toEqual(['x1', 'y1']);
  });
});
