import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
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

  it('returns results and propagates errors', async () => {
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

  it('never exceeds concurrency and starts in order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    let active = 0;
    let max = 0;
    const ds = Array.from({ length: 5 }, defer);
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        active++;
        max = Math.max(max, active);
        await d.promise;
        active--;
        return i;
      }),
    );
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    expect(started).toEqual([0, 1]);
    ds[1].resolve();
    await ps[1];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);
    ds.forEach((d) => d.resolve());
    expect(await Promise.all(ps)).toEqual([0, 1, 2, 3, 4]);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(max).toBe(2);
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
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

  it('onIdle resolves immediately when empty and waits otherwise', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const d = defer();
    let done = false;
    q.add(() => d.promise);
    q.add(() => 1);
    const idle = q.onIdle().then(() => (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    d.resolve();
    await idle;
    expect(done).toBe(true);
  });
});
