import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = () => {
  let resolve!: (v?: any) => void;
  let reject!: (e?: any) => void;
  const promise = new Promise<any>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('createQueue', () => {
  it('throws RangeError for invalid concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, undefined as any, '2' as any]) {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    }
  });

  it('limits concurrency and keeps order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ds = [0, 1, 2, 3].map(() => deferred());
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
    ds[0].resolve('a');
    ds[2].resolve('c');
    ds[3].resolve('d');
    expect(await Promise.all(ps)).toEqual(['a', 'b', 'c', 'd']);
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('returns results of sync tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    expect(await q.add(() => 42)).toBe(42);
  });

  it('failures do not break other tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('boom');
    });
    const b = q.add(() => {
      throw new Error('sync');
    });
    const c = q.add(() => 'ok');
    await expect(a).rejects.toThrow('boom');
    await expect(b).rejects.toThrow('sync');
    await expect(c).resolves.toBe('ok');
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('onIdle resolves immediately when empty and waits otherwise', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const d = deferred();
    q.add(() => d.promise);
    q.add(() => 1);
    let idle = false;
    const w = q.onIdle().then(() => {
      idle = true;
    });
    await Promise.resolve();
    expect(idle).toBe(false);
    d.resolve();
    await w;
    expect(idle).toBe(true);
    expect(q.running).toBe(0);
  });
});
