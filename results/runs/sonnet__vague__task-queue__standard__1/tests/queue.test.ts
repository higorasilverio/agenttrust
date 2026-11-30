import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((a) => {
    resolve = a;
  });
  return { promise, resolve };
};

describe('createQueue', () => {
  it.each([0, -1, 1.5, NaN, Infinity, undefined as any])('throws RangeError for %s', (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });

  it('returns results, including sync tasks', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 'a')).toBe('a');
  });

  it('limits concurrency, keeps order, reports running/pending', async () => {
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
    ds[1].resolve();
    await ps[1];
    await Promise.resolve();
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

  it('failing tasks reject but do not break others', async () => {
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
  });

  it('onIdle resolves immediately when empty and waits otherwise', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const d = deferred();
    q.add(() => d.promise);
    let idle = false;
    const i = q.onIdle().then(() => {
      idle = true;
    });
    await Promise.resolve();
    expect(idle).toBe(false);
    d.resolve();
    await i;
    expect(idle).toBe(true);
  });

  it('onIdle resolves even when the last task fails', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    await q.onIdle();
  });
});
