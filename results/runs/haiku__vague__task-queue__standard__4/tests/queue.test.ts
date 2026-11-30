import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, NaN, '2' as unknown as number, undefined as unknown as number])(
    'throws RangeError for concurrency %s',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );

  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('createQueue behavior', () => {
  it('returns the task result', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'ok')).resolves.toBe('ok');
  });

  it('rejects with the task error', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('never exceeds concurrency and tracks running/pending', async () => {
    const q = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;
    const results: Promise<number>[] = [];
    for (let i = 0; i < 6; i++) {
      results.push(
        q.add(async () => {
          active++;
          maxActive = Math.max(maxActive, active);
          await delay(10);
          active--;
          return i;
        }),
      );
    }
    expect(q.running).toBe(2);
    expect(q.pending).toBe(4);
    await expect(Promise.all(results)).resolves.toEqual([0, 1, 2, 3, 4, 5]);
    expect(maxActive).toBe(2);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    const ps = [1, 2, 3].map((n) =>
      q.add(async () => {
        await delay(5 * (4 - n));
        order.push(n);
      }),
    );
    await Promise.all(ps);
    expect(order).toEqual([1, 2, 3]);
  });

  it('a failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const bad = q.add(() => {
      throw new Error('fail');
    });
    const good = q.add(async () => 'fine');
    await expect(bad).rejects.toThrow('fail');
    await expect(good).resolves.toBe('fine');
  });

  it('onIdle resolves immediately when empty', async () => {
    const q = createQueue({ concurrency: 3 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('onIdle waits until all tasks, including failed ones, are finished', async () => {
    const q = createQueue({ concurrency: 2 });
    let done = 0;
    q.add(async () => {
      await delay(10);
      done++;
    });
    q.add(() => {
      throw new Error('x');
    }).catch(() => {});
    q.add(async () => {
      await delay(20);
      done++;
    });
    q.add(async () => {
      done++;
    });
    await q.onIdle();
    expect(done).toBe(3);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});
