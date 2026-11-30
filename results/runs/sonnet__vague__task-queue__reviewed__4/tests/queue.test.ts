import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
  let resolve!: (v?: any) => void;
  const promise = new Promise<any>((r) => (resolve = r));
  return { promise, resolve };
};

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue', () => {
  it('rejects invalid concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, undefined as any, '2' as any]) {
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
    ds[0].resolve('a');
    await ps[0];
    await tick();
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    ds[1].resolve();
    ds[2].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2, 3]);
    ds[3].resolve('d');
    await q.onIdle();
    expect(await ps[3]).toBe('d');
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('returns results and errors without breaking others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('boom');
    });
    const b = q.add(() => {
      throw new Error('sync');
    });
    const c = q.add(() => 42);
    await expect(a).rejects.toThrow('boom');
    await expect(b).rejects.toThrow('sync');
    expect(await c).toBe(42);
    await q.onIdle();
    expect(q.running).toBe(0);
  });

  it('onIdle resolves immediately when empty and waits otherwise', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const d = defer();
    q.add(() => d.promise);
    let idle = false;
    const w = q.onIdle().then(() => (idle = true));
    await tick();
    expect(idle).toBe(false);
    d.resolve();
    await w;
    expect(idle).toBe(true);
  });
});
