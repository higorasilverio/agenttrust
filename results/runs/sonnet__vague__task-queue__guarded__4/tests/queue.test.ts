import { describe, expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('queue', () => {
  test('resolves with result (sync and async tasks)', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(() => 1)).resolves.toBe(1);
    await expect(q.add(async () => 2)).resolves.toBe(2);
  });

  test('rejects with the task error, including sync throws', async () => {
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

  test('a failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(async () => {
        throw new Error('x');
      }),
      q.add(async () => 'ok1'),
      q.add(async () => 'ok2'),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  test('running and pending reflect state', async () => {
    const q = createQueue({ concurrency: 2 });
    const ps = [1, 2, 3, 4, 5].map(() => q.add(() => sleep(10)));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    await Promise.all(ps);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  test('onIdle resolves immediately when idle and after all work otherwise', async () => {
    const q = createQueue({ concurrency: 2 });
    await q.onIdle();
    let done = 0;
    for (let i = 0; i < 5; i++) {
      q.add(async () => {
        await sleep(5);
        done++;
      }).catch(() => {});
    }
    q.add(async () => {
      throw new Error('f');
    }).catch(() => {});
    await q.onIdle();
    expect(done).toBe(5);
    expect(q.running + q.pending).toBe(0);
  });

  test('order is preserved with concurrency > 1 and limit respected', async () => {
    const q = createQueue({ concurrency: 3 });
    const started: number[] = [];
    let active = 0;
    let max = 0;
    await Promise.all(
      Array.from({ length: 10 }, (_, n) =>
        q.add(async () => {
          started.push(n);
          active++;
          max = Math.max(max, active);
          await sleep(3);
          active--;
        }),
      ),
    );
    expect(started).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(max).toBe(3);
  });

  test.each([0, -1, 1.5, NaN, Infinity, '2' as unknown as number])(
    'invalid concurrency %s throws RangeError',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );
});
