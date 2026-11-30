import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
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
    for (const c of [0, -1, 1.5, NaN, Infinity, undefined as any, '2' as any]) {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    }
  });

  it('returns results and propagates errors', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 'a')).toBe('a');
    await expect(q.add(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(
      q.add(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });

  it('limits concurrency, keeps order, and reports counts', async () => {
    const q = createQueue({ concurrency: 2 });
    const ds = [defer(), defer(), defer(), defer()];
    const started: number[] = [];
    let active = 0;
    let max = 0;
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        max = Math.max(max, ++active);
        await d.promise;
        active--;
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
    ds[0].resolve();
    ds[2].resolve();
    ds[3].resolve();
    expect(await Promise.all(ps)).toEqual([0, 1, 2, 3]);
    expect(started).toEqual([0, 1, 2, 3]);
    expect(max).toBe(2);
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('a failing task does not block others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('boom');
    });
    const b = q.add(() => 'ok');
    await expect(a).rejects.toThrow('boom');
    expect(await b).toBe('ok');
    await q.onIdle();
  });

  it('onIdle resolves immediately when empty and after all work finishes', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const d = defer();
    let idle = false;
    q.add(() => d.promise).catch(() => {});
    q.add(() => 2);
    const i = q.onIdle().then(() => (idle = true));
    await Promise.resolve();
    expect(idle).toBe(false);
    d.reject(new Error('fail'));
    await i;
    expect(idle).toBe(true);
    expect(q.running).toBe(0);
  });
});
