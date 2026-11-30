import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((a) => {
    resolve = a;
  });
  return { promise, resolve };
};

describe('createQueue', () => {
  it('validates concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    }
  });

  it('limits concurrency and starts in order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ds = [defer(), defer(), defer(), defer()];
    const ps = ds.map((d, i) =>
      q.add(() => {
        started.push(i);
        return d.promise;
      }),
    );
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    ds[1].resolve(); // next starts without waiting for task 0
    await ps[1];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(2);
    ds[0].resolve();
    ds[2].resolve();
    ds[3].resolve();
    await q.onIdle();
    expect(started).toEqual([0, 1, 2, 3]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('resolves values, sync and async', async () => {
    const q = createQueue({ concurrency: 1 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 'a')).toBe('a');
  });

  it('rejects with same error, incl. sync throw, and keeps working', async () => {
    const q = createQueue({ concurrency: 1 });
    const e1 = new Error('x');
    const e2 = new Error('y');
    let p1!: Promise<unknown>;
    let p2!: Promise<unknown>;
    expect(() => {
      p1 = q.add(() => {
        throw e1;
      });
      p2 = q.add(() => Promise.reject(e2));
    }).not.toThrow();
    await expect(p1).rejects.toBe(e1);
    await expect(p2).rejects.toBe(e2);
    expect(await q.add(() => 3)).toBe(3);
    await q.onIdle();
    expect(q.running).toBe(0);
  });

  it('onIdle resolves when idle, on failures, and for many callers', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    q.add(() => {
      throw new Error('boom');
    }).catch(() => {});
    await Promise.all([q.onIdle(), q.onIdle()]);
  });

  it('onIdle waits for tasks added by tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    let done = false;
    q.add(async () => {
      q.add(async () => {
        await new Promise((r) => setTimeout(r, 10));
        done = true;
      });
    });
    await q.onIdle();
    expect(done).toBe(true);
  });

  it('queues have independent state', async () => {
    const a = createQueue({ concurrency: 1 });
    const b = createQueue({ concurrency: 1 });
    const d = defer();
    a.add(() => d.promise);
    expect(a.running).toBe(1);
    expect(b.running).toBe(0);
    d.resolve();
    await a.onIdle();
  });
});
