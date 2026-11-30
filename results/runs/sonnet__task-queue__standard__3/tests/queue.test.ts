import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
  let resolve!: (v?: any) => void;
  const promise = new Promise<any>((r) => (resolve = r));
  return { promise, resolve };
};

describe('createQueue', () => {
  it('validates concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, Infinity, '2' as any]) {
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
    ds[1].resolve('b');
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

  it('resolves values and rejects with same error, including sync throw', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('x');
    expect(await q.add(() => 5)).toBe(5);
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
    let p!: Promise<unknown>;
    expect(() => {
      p = q.add(() => {
        throw err;
      });
    }).not.toThrow();
    await expect(p).rejects.toBe(err);
    expect(await q.add(async () => 'ok')).toBe('ok');
    await q.onIdle();
  });

  it('onIdle resolves when idle, after failures, and for nested adds', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const done: string[] = [];
    q.add(() => {
      throw new Error('f');
    }).catch(() => {});
    q.add(async () => {
      q.add(async () => {
        done.push('nested');
      });
    });
    const a = q.onIdle();
    const b = q.onIdle();
    await Promise.all([a, b]);
    expect(done).toEqual(['nested']);
    expect(q.running).toBe(0);
  });

  it('keeps independent state per queue', async () => {
    const q1 = createQueue({ concurrency: 1 });
    const q2 = createQueue({ concurrency: 1 });
    const d = defer();
    q1.add(() => d.promise);
    expect(q1.running).toBe(1);
    expect(q2.running).toBe(0);
    d.resolve();
    await q1.onIdle();
  });
});
