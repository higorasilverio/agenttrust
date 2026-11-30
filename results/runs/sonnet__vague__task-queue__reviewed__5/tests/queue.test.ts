import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = () => {
  let resolve!: (v?: any) => void;
  const promise = new Promise<any>((r) => (resolve = r));
  return { promise, resolve };
};

describe('createQueue', () => {
  it('throws RangeError on invalid concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, Infinity, undefined as any, '2' as any]) {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    }
  });

  it('returns results and errors', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 'a')).toBe('a');
    await expect(
      q.add(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
    await expect(
      q.add(async () => {
        throw new Error('async');
      }),
    ).rejects.toThrow('async');
  });

  it('respects concurrency and order, reports counts', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ds = [deferred(), deferred(), deferred(), deferred()];
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        await d.promise;
        return i;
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
    expect(q.pending).toBe(1);
    ds[0].resolve();
    ds[2].resolve();
    ds[3].resolve();
    expect(await Promise.all(ps)).toEqual([0, 1, 2, 3]);
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('a failing task does not block others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('x');
    });
    const b = q.add(() => 'ok');
    await expect(a).rejects.toThrow('x');
    expect(await b).toBe('ok');
    await q.onIdle();
  });

  it('onIdle resolves immediately when empty and after all work', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    let done = 0;
    for (let i = 0; i < 3; i++) {
      q.add(async () => {
        await new Promise((r) => setTimeout(r, 5));
        done++;
      }).catch(() => {});
    }
    await q.onIdle();
    expect(done).toBe(3);
  });
});
