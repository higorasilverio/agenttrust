import { describe, expect, it } from 'vitest';
import { createQueue, type Task } from '../src/index';

const failing = (error: unknown): Task => async () => {
  throw error;
};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects maxAttempts %s', (maxAttempts) => {
    expect(() => createQueue({ maxAttempts })).toThrow(RangeError);
  });

  it('rejects an empty id', () => {
    const queue = createQueue({ maxAttempts: 1 });
    expect(() => queue.add('', async () => {})).toThrow(RangeError);
    expect(queue.size()).toBe(0);
  });

  it('runs nothing until drain, then runs in order, once each', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', async (n) => void log.push(`a${n}`));
    queue.add('b', async (n) => void log.push(`b${n}`));
    expect(log).toEqual([]);
    expect(queue.size()).toBe(2);
    await queue.drain();
    await queue.drain();
    expect(log).toEqual(['a1', 'b1']);
    expect(queue.size()).toBe(0);
  });

  it('resolves with no jobs', async () => {
    await expect(createQueue({ maxAttempts: 1 }).drain()).resolves.toBeUndefined();
  });

  it('retries rejections and direct throws before the next job', async () => {
    const queue = createQueue({ maxAttempts: 3 });
    const log: string[] = [];
    queue.add('a', (n) => {
      log.push(`a${n}`);
      if (n === 1) throw new Error('sync');
      return n === 2 ? Promise.reject(new Error('async')) : Promise.resolve();
    });
    queue.add('b', async (n) => void log.push(`b${n}`));
    await queue.drain();
    expect(log).toEqual(['a1', 'a2', 'a3', 'b1']);
    expect(queue.deadLetters()).toEqual([]);
  });

  it('dead-letters exhausted jobs, continues, and keeps the list', async () => {
    const queue = createQueue({ maxAttempts: 2 });
    const calls: number[] = [];
    const last = new Error('last');
    let ran = false;
    queue.add('x', async (n) => {
      calls.push(n);
      throw n === 2 ? last : new Error('first');
    });
    queue.add('ok', async () => void (ran = true));
    queue.add('y', failing('nope'));
    await expect(queue.drain()).resolves.toBeUndefined();
    const expected = [
      { id: 'x', attempts: 2, error: last },
      { id: 'y', attempts: 2, error: 'nope' },
    ];
    expect(ran).toBe(true);
    expect(queue.size()).toBe(0);
    expect(queue.deadLetters()).toEqual(expected);
    queue.deadLetters().pop();
    await queue.drain();
    expect(calls).toEqual([1, 2]);
    expect(queue.deadLetters()).toEqual(expected);
  });

  it('runs a job added right after an empty drain', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    let ran = false;
    void queue.drain();
    queue.add('a', async () => void (ran = true));
    await queue.drain();
    expect(ran).toBe(true);
  });

  it('keeps one job at a time across overlapping drains', async () => {
    const queue = createQueue({ maxAttempts: 1 });
    const log: string[] = [];
    const job = (id: string): Task => async () => {
      log.push(`start ${id}`);
      await new Promise((r) => setTimeout(r, 5));
      log.push(`end ${id}`);
    };
    queue.add('a', job('a'));
    queue.add('b', job('b'));
    await Promise.all([queue.drain(), queue.drain()]);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b']);
  });
});
