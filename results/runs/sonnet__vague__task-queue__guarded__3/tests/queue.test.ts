import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('rejects with the task error', async () => {
  const q = createQueue({ concurrency: 1 });
  await expect(
    q.add(async () => {
      throw new Error('boom');
    }),
  ).rejects.toThrow('boom');
});

test('sync throw and sync return values are handled', async () => {
  const q = createQueue({ concurrency: 1 });
  await expect(
    q.add(() => {
      throw new Error('sync');
    }),
  ).rejects.toThrow('sync');
  await expect(q.add(() => 7)).resolves.toBe(7);
});

test('a failing task does not block or break the others', async () => {
  const q = createQueue({ concurrency: 1 });
  const results = await Promise.allSettled([
    q.add(async () => 1),
    q.add(async () => {
      throw new Error('x');
    }),
    q.add(async () => 3),
  ]);
  expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
  expect((results[2] as PromiseFulfilledResult<number>).value).toBe(3);
  await q.onIdle();
  expect(q.running).toBe(0);
});

test('running and pending metrics', async () => {
  const q = createQueue({ concurrency: 2 });
  const ps = [1, 2, 3, 4].map(() => q.add(() => sleep(10)));
  expect(q.running).toBe(2);
  expect(q.pending).toBe(2);
  await Promise.all(ps);
  expect(q.running).toBe(0);
  expect(q.pending).toBe(0);
});

test('onIdle resolves immediately when empty', async () => {
  await createQueue({ concurrency: 1 }).onIdle();
});

test('onIdle waits for all tasks, including failed ones', async () => {
  const q = createQueue({ concurrency: 2 });
  let done = 0;
  q.add(async () => {
    await sleep(5);
    done++;
  });
  q.add(async () => {
    await sleep(10);
    done++;
    throw new Error('e');
  }).catch(() => {});
  q.add(async () => {
    await sleep(5);
    done++;
  });
  await q.onIdle();
  expect(done).toBe(3);
});

test('invalid concurrency throws RangeError', () => {
  for (const c of [0, -1, 1.5, NaN, Infinity, undefined as unknown as number]) {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  }
});
