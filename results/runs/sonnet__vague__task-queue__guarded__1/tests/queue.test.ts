import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// SPEC: "caller gets the result of the task, or its error"
test('rejects with the task error (async and sync throw)', async () => {
  const q = createQueue({ concurrency: 1 });
  await expect(q.add(async () => { throw new Error('a'); })).rejects.toThrow('a');
  await expect(q.add(() => { throw new Error('b'); })).rejects.toThrow('b');
  await expect(q.add(() => 7)).resolves.toBe(7);
});

// SPEC: "one failing task must not block or break the others"
test('failing task does not block others', async () => {
  const q = createQueue({ concurrency: 1 });
  const results = await Promise.allSettled([
    q.add(async () => { throw new Error('x'); }),
    q.add(async () => 'ok'),
    q.add(async () => 'ok2'),
  ]);
  expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
  await q.onIdle();
  expect(q.running).toBe(0);
});

// SPEC: running / pending
test('running and pending reflect state', async () => {
  const q = createQueue({ concurrency: 2 });
  const ps = [1, 2, 3, 4, 5].map(() => q.add(() => sleep(10)));
  expect(q.running).toBe(2);
  expect(q.pending).toBe(3);
  await Promise.all(ps);
  expect(q.running).toBe(0);
  expect(q.pending).toBe(0);
});

// SPEC: onIdle
test('onIdle resolves immediately when empty', async () => {
  await createQueue({ concurrency: 1 }).onIdle();
});

test('onIdle waits for all tasks, including failing ones', async () => {
  const q = createQueue({ concurrency: 2 });
  let done = 0;
  q.add(async () => { await sleep(10); done++; });
  q.add(async () => { await sleep(20); done++; throw new Error('e'); }).catch(() => {});
  q.add(async () => { await sleep(5); done++; });
  await q.onIdle();
  expect(done).toBe(3);
});

// SPEC: invalid concurrency throws RangeError
test('invalid concurrency throws RangeError', () => {
  for (const c of [0, -1, 1.5, NaN, undefined as unknown as number]) {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  }
});

// SPEC: limit and order
test('limit and start order with concurrency 3', async () => {
  const q = createQueue({ concurrency: 3 });
  const started: number[] = [];
  let active = 0;
  let max = 0;
  const ids = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  await Promise.all(ids.map((n) => q.add(async () => {
    started.push(n);
    active++;
    max = Math.max(max, active);
    await sleep(2);
    active--;
  })));
  expect(max).toBe(3);
  expect(started).toEqual(ids);
});
