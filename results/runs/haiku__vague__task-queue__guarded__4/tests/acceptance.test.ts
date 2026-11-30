import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('acceptance: add resolves with the result of the task', async () => {
  const queue = createQueue({ concurrency: 2 });
  await expect(queue.add(async () => 42)).resolves.toBe(42);
});

test('acceptance: never more than the limit at the same time', async () => {
  const queue = createQueue({ concurrency: 2 });
  let active = 0;
  let max = 0;
  const task = async () => {
    active++;
    max = Math.max(max, active);
    await sleep(5);
    active--;
  };

  await Promise.all([queue.add(task), queue.add(task), queue.add(task), queue.add(task)]);
  expect(max).toBe(2);
});

test('acceptance: tasks start in the order they were added', async () => {
  const queue = createQueue({ concurrency: 1 });
  const started: number[] = [];
  await Promise.all([1, 2, 3].map((n) => queue.add(async () => void started.push(n))));
  expect(started).toEqual([1, 2, 3]);
});
