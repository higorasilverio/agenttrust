import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('resolves with task result (sync and async)', async () => {
  const q = createQueue({ concurrency: 1 });
  await expect(q.add(() => 1)).resolves.toBe(1);
  await expect(q.add(async () => 2)).resolves.toBe(2);
});

test('rejects with the task error, sync throw too', async () => {
  const q = createQueue({ concurrency: 1 });
  await expect(
    q.add(async () => {
      throw new Error('a');
    }),
  ).rejects.toThrow('a');
  await expect(
    q.add(() => {
      throw new Error('b');
    }),
  ).rejects.toThrow('b');
});

test('failing task does not block or break others', async () => {
  const q = createQueue({ concurrency: 1 });
  const bad = q.add(async () => {
    throw new Error('x');
  });
  const good = q.add(async () => 'ok');
  await expect(bad).rejects.toThrow('x');
  await expect(good).resolves.toBe('ok');
  await q.onIdle();
  expect(q.running).toBe(0);
});

test('never exceeds concurrency and starts in order', async () => {
  const q = createQueue({ concurrency: 3 });
  let active = 0;
  let max = 0;
  const started: number[] = [];
  await Promise.all(
    Array.from({ length: 10 }, (_, n) =>
      q.add(async () => {
        started.push(n);
        active++;
        max = Math.max(max, active);
        await sleep(2);
        active--;
      }),
    ),
  );
  expect(max).toBe(3);
  expect(started).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('running and pending metrics', async () => {
  const q = createQueue({ concurrency: 2 });
  const ps = [1, 2, 3, 4].map(() => q.add(() => sleep(5)));
  expect(q.running).toBe(2);
  expect(q.pending).toBe(2);
  await Promise.all(ps);
  expect(q.running).toBe(0);
  expect(q.pending).toBe(0);
});

test('onIdle resolves immediately when empty and after all work finishes', async () => {
  const q = createQueue({ concurrency: 1 });
  await q.onIdle();
  let done = 0;
  for (let i = 0; i < 3; i++) {
    void q.add(async () => {
      await sleep(3);
      done++;
    });
  }
  await Promise.all([q.onIdle(), q.onIdle()]);
  expect(done).toBe(3);
});

test('onIdle resolves even if tasks fail', async () => {
  const q = createQueue({ concurrency: 1 });
  q.add(async () => {
    throw new Error('x');
  }).catch(() => {});
  await q.onIdle();
  expect(q.running).toBe(0);
});

test.each([0, -1, 1.5, NaN, Infinity, '2' as any, undefined as any])(
  'invalid concurrency %s throws RangeError',
  (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  },
);
