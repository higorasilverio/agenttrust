import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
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
    const ds = [deferred(), deferred(), deferred(), deferred()];
    const ps = ds.map((d, i) =>
      q.add(() => {
        started.push(i);
        return d.promise;
      }),
    );
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    ds[1].resolve();
    await ps[1];
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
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

  it('rejects with same error, including sync throws, and keeps working', async () => {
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
    expect(q.running).toBe(0);
  });

  it('onIdle resolves when idle, and with failures', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    q.add(() => {
      throw new Error('boom');
    }).catch(() => {});
    q.add(async () => {
      throw new Error('boom');
    }).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('onIdle waits for tasks added by tasks; all callers resolve', async () => {
    const q = createQueue({ concurrency: 1 });
    let inner = false;
    q.add(async () => {
      await Promise.resolve();
      q.add(async () => {
        await new Promise((r) => setTimeout(r, 5));
        inner = true;
      });
    });
    const a = q.onIdle();
    const b = q.onIdle();
    await Promise.all([a, b]);
    expect(inner).toBe(true);
  });

  it('queues have independent state', () => {
    const q1 = createQueue({ concurrency: 1 });
    const q2 = createQueue({ concurrency: 1 });
    const d = deferred();
    q1.add(() => d.promise);
    expect(q1.running).toBe(1);
    expect(q2.running).toBe(0);
    d.resolve();
  });
});
