import { describe, expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

describe('queue', () => {
  test('resolves with task result (sync and async)', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 1)).resolves.toBe(1);
    await expect(q.add(async () => 'a')).resolves.toBe('a');
  });

  test('rejects with the task error, including sync throws', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(
      q.add(async () => {
        throw new Error('x');
      }),
    ).rejects.toThrow('x');
    await expect(
      q.add(() => {
        throw new Error('y');
      }),
    ).rejects.toThrow('y');
  });

  test('a failing task does not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(async () => {
        throw new Error('boom');
      }),
      q.add(async () => 2),
      q.add(async () => 3),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  test('respects the concurrency limit and order', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let max = 0;
    const started: number[] = [];
    await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        q.add(async () => {
          started.push(i);
          active++;
          max = Math.max(max, active);
          await sleep(3);
          active--;
        }),
      ),
    );
    expect(max).toBe(3);
    expect(started).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  test('running and pending reflect state', async () => {
    const q = createQueue({ concurrency: 2 });
    const d = deferred();
    const ps = [1, 2, 3, 4].map(() => q.add(() => d.promise));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    d.resolve();
    await Promise.all(ps);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  test('onIdle resolves immediately when empty', async () => {
    await expect(createQueue({ concurrency: 1 }).onIdle()).resolves.toBeUndefined();
  });

  test('onIdle waits for all tasks, even failing ones', async () => {
    const q = createQueue({ concurrency: 1 });
    let done = 0;
    q.add(async () => {
      await sleep(5);
      done++;
    });
    q.add(async () => {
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

  test.each([0, -1, 1.5, NaN, Infinity, undefined as unknown as number])(
    'invalid concurrency %s throws RangeError',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );
});
