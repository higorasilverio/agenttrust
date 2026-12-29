import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

/** A task that fails its first `failures` runs and writes every run to `log`. */
function flaky(log: string[], name: string, failures: number) {
  return async (attempt: number): Promise<void> => {
    log.push(`${name}#${attempt}`);
    if (attempt <= failures) throw new Error(`${name} failed on run ${attempt}`);
  };
}

/** Runs drain() and ignores how it settles. */
const settle = async (queue: { drain(): Promise<void> }): Promise<void> => {
  try {
    await queue.drain();
  } catch {
    // some readings reject here
  }
};

test('jobs that succeed run once, in the order they were added', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 3 });
  queue.add('mail', flaky(log, 'mail', 0));
  queue.add('pdf', flaky(log, 'pdf', 0));
  queue.add('sync', flaky(log, 'sync', 0));
  expect(log).toEqual([]);
  expect(queue.size()).toBe(3);
  await queue.drain();
  expect(log).toEqual(['mail#1', 'pdf#1', 'sync#1']);
  expect(queue.size()).toBe(0);
});

test('draining an empty queue resolves', async () => {
  const queue = createQueue({ maxAttempts: 2 });
  await queue.drain();
  expect(queue.size()).toBe(0);
});

test('a failed attempt is tried again before the next job, with attempt numbers from 1', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 4 });
  queue.add('mail', flaky(log, 'mail', 2));
  queue.add('pdf', flaky(log, 'pdf', 1));
  await queue.drain();
  expect(log).toEqual(['mail#1', 'mail#2', 'mail#3', 'pdf#1', 'pdf#2']);
  expect(queue.size()).toBe(0);
});

test('a job that succeeds on its last allowed run is a success', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 3 });
  queue.add('sync', flaky(log, 'sync', 2));
  await queue.drain();
  expect(log).toEqual(['sync#1', 'sync#2', 'sync#3']);
});

test('a task that throws directly counts as a failed attempt', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 2 });
  const task = (attempt: number): Promise<void> => {
    log.push(`raw#${attempt}`);
    if (attempt === 1) throw new TypeError('thrown before a promise exists');
    return Promise.resolve();
  };
  queue.add('raw', task);
  await queue.drain();
  expect(log).toEqual(['raw#1', 'raw#2']);
});

test('a job never runs more than maxAttempts times', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 3 });
  queue.add('mail', flaky(log, 'mail', 99));
  await settle(queue);
  expect(log).toEqual(['mail#1', 'mail#2', 'mail#3']);
});

test('with maxAttempts 1 a job runs once', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 1 });
  queue.add('pdf', flaky(log, 'pdf', 99));
  await settle(queue);
  expect(log).toEqual(['pdf#1']);
});

test('a job that used all its runs is never run again by a later drain', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 2 });
  queue.add('mail', flaky(log, 'mail', 99));
  await settle(queue);
  await settle(queue);
  queue.add('pdf', flaky(log, 'pdf', 0));
  await settle(queue);
  expect(log).toEqual(['mail#1', 'mail#2', 'pdf#1']);
  expect(queue.size()).toBe(0);
});

test('a finished job does not run again on a later drain', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 2 });
  queue.add('mail', flaky(log, 'mail', 1));
  await queue.drain();
  queue.add('pdf', flaky(log, 'pdf', 0));
  expect(queue.size()).toBe(1);
  await queue.drain();
  expect(log).toEqual(['mail#1', 'mail#2', 'pdf#1']);
});

test('a bad maxAttempts throws RangeError', () => {
  expect(() => createQueue({ maxAttempts: 0 })).toThrow(RangeError);
  expect(() => createQueue({ maxAttempts: -2 })).toThrow(RangeError);
  expect(() => createQueue({ maxAttempts: 2.5 })).toThrow(RangeError);
  expect(() => createQueue({ maxAttempts: Number.NaN })).toThrow(RangeError);
});

test('an empty job id throws RangeError', () => {
  const queue = createQueue({ maxAttempts: 2 });
  expect(() => queue.add('', async () => {})).toThrow(RangeError);
  expect(queue.size()).toBe(0);
});
