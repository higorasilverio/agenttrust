import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

type DeadLetter = { id: string; attempts: number; error: unknown };
type WithDeadLetters = { deadLetters(): DeadLetter[] };

function flaky(log: string[], name: string, failures: number, error: Error = new Error(`${name} is down`)) {
  return async (attempt: number): Promise<void> => {
    log.push(`${name}#${attempt}`);
    if (attempt <= failures) throw error;
  };
}

test('a job that used all its runs goes to the dead-letter list and drain resolves', async () => {
  const log: string[] = [];
  const boom = new Error('storage is down');
  const queue = createQueue({ maxAttempts: 2 });
  queue.add('mail', flaky(log, 'mail', 0));
  queue.add('pdf', flaky(log, 'pdf', 99, boom));
  queue.add('sync', flaky(log, 'sync', 0));
  await queue.drain();
  expect(log).toEqual(['mail#1', 'pdf#1', 'pdf#2', 'sync#1']);
  expect(queue.size()).toBe(0);
  const dead = (queue as unknown as WithDeadLetters).deadLetters();
  expect(dead).toHaveLength(1);
  expect(dead[0]!.id).toBe('pdf');
  expect(dead[0]!.attempts).toBe(2);
  expect(dead[0]!.error).toBe(boom);
});

test('the dead-letter list is empty when nothing failed for good', async () => {
  const log: string[] = [];
  const queue = createQueue({ maxAttempts: 3 });
  expect((queue as unknown as WithDeadLetters).deadLetters()).toEqual([]);
  queue.add('mail', flaky(log, 'mail', 2));
  await queue.drain();
  expect((queue as unknown as WithDeadLetters).deadLetters()).toEqual([]);
});

test('dead letters are listed oldest first and stay over later drains', async () => {
  const log: string[] = [];
  const first = new Error('first');
  const second = new Error('second');
  const queue = createQueue({ maxAttempts: 1 });
  queue.add('a', flaky(log, 'a', 99, first));
  queue.add('b', flaky(log, 'b', 0));
  queue.add('c', flaky(log, 'c', 99, second));
  await queue.drain();
  queue.add('d', flaky(log, 'd', 99, first));
  await queue.drain();
  expect(log).toEqual(['a#1', 'b#1', 'c#1', 'd#1']);
  const dead = (queue as unknown as WithDeadLetters).deadLetters();
  expect(dead.map((entry) => entry.id)).toEqual(['a', 'c', 'd']);
  expect(dead.map((entry) => entry.attempts)).toEqual([1, 1, 1]);
  expect(dead[1]!.error).toBe(second);
});
