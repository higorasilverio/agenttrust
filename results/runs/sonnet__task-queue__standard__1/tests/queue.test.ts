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
    ds[1].resolve();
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

  it('resolves values and rejects with the same error', async () => {
    const q = createQueue({ concurrency: 1 });
    expect(await q.add(() => 5)).toBe(5);
    expect(await q.add(async () => 'a')).toBe('a');
    const err = new Error('x');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
  });

  it('handles sync throws and keeps working', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('sync');
    let p!: Promise<unknown>;
    expect(() => {
      p = q.add(() => {
        throw err;
      });
    }).not.toThrow();
    const next = q.add(() => 'ok');
    await expect(p).rejects.toBe(err);
    expect(await next).toBe('ok');
    expect(q.running).toBe(0);
  });

  it('onIdle resolves when idle, after failures, for multiple callers', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    q.add(() => {
      throw new Error('boom');
    }).catch(() => {});
    await Promise.all([q.onIdle(), q.onIdle()]);
    expect(q.running).toBe(0);
  });

  it('onIdle waits for tasks added by running tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    let inner = false;
    q.add(async () => {
      q.add(async () => {
        await Promise.resolve();
        inner = true;
      });
    });
    await q.onIdle();
    expect(inner).toBe(true);
  });

  it('queues have separate state', async () => {
    const a = createQueue({ concurrency: 1 });
    const b = createQueue({ concurrency: 1 });
    const d = defer();
    a.add(() => d.promise);
    expect(a.running).toBe(1);
    expect(b.running).toBe(0);
    await b.onIdle();
    d.resolve();
    await a.onIdle();
  });
});
