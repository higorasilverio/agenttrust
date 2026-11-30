import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
  let resolve!: (v?: any) => void;
  const promise = new Promise<any>((r) => (resolve = r));
  return { promise, resolve };
};

describe('createQueue', () => {
  it('validates concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    }
  });

  it('limits concurrency and keeps order', async () => {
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
    ds[0].resolve();
    ds[2].resolve();
    ds[3].resolve();
    await q.onIdle();
    expect(started).toEqual([0, 1, 2, 3]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('resolves values and rejects with same error; sync throws', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('x');
    await expect(q.add(() => 5)).resolves.toBe(5);
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
    const p = q.add(() => {
      throw err;
    });
    await expect(p).rejects.toBe(err);
    await expect(q.add(() => 'ok')).resolves.toBe('ok');
  });

  it('onIdle works when idle, after failures, and with nested adds', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    let nested = false;
    q.add(() => {
      throw new Error('f');
    }).catch(() => {});
    q.add(async () => {
      q.add(async () => {
        nested = true;
      });
    });
    await q.onIdle();
    expect(nested).toBe(true);
    expect(q.running).toBe(0);
  });

  it('multiple onIdle callers resolve; queues are independent', async () => {
    const q = createQueue({ concurrency: 1 });
    const other = createQueue({ concurrency: 1 });
    const d = defer();
    q.add(() => d.promise);
    const a = q.onIdle();
    const b = q.onIdle();
    expect(other.running).toBe(0);
    d.resolve();
    await Promise.all([a, b]);
  });
});
