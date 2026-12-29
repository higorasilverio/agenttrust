import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

function flaky(log: string[], name: string, failures: number, error: Error = new Error(`${name} is down`)) {
  return async (attempt: number): Promise<void> => {
    log.push(`${name}#${attempt}`);
    if (attempt <= failures) throw error;
  };
}

test('drain rejects with the error of the last run and stops there', async () => {
  const log: string[] = [];
  const boom = new Error('storage is down');
  const queue = createQueue({ maxAttempts: 2 });
  queue.add('mail', flaky(log, 'mail', 0));
  queue.add('pdf', flaky(log, 'pdf', 99, boom));
  queue.add('sync', flaky(log, 'sync', 0));
  await expect(queue.drain()).rejects.toBe(boom);
  expect(log).toEqual(['mail#1', 'pdf#1', 'pdf#2']);
  expect(queue.size()).toBe(1);
});

test('the jobs behind the failed job run on the next drain, the failed job is gone', async () => {
  const log: string[] = [];
  const first = new Error('first');
  const queue = createQueue({ maxAttempts: 1 });
  queue.add('a', flaky(log, 'a', 99, first));
  queue.add('b', flaky(log, 'b', 0));
  queue.add('c', flaky(log, 'c', 0));
  await expect(queue.drain()).rejects.toBe(first);
  expect(queue.size()).toBe(2);
  await queue.drain();
  expect(log).toEqual(['a#1', 'b#1', 'c#1']);
  expect(queue.size()).toBe(0);
});

test('the error is the one from the last run, not from an earlier run', async () => {
  const log: string[] = [];
  const errors = [new Error('run 1'), new Error('run 2'), new Error('run 3')];
  const queue = createQueue({ maxAttempts: 3 });
  queue.add('sync', async (attempt) => {
    log.push(`sync#${attempt}`);
    throw errors[attempt - 1];
  });
  queue.add('late', flaky(log, 'late', 0));
  await expect(queue.drain()).rejects.toBe(errors[2]);
  expect(log).toEqual(['sync#1', 'sync#2', 'sync#3']);
  await queue.drain();
  expect(log).toEqual(['sync#1', 'sync#2', 'sync#3', 'late#1']);
});
