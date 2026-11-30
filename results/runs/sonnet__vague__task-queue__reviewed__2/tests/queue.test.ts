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
  it('rejects invalid concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, Infinity, '2' as any, undefined as any]) {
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

  it('limits concurrency, keeps order, reports metrics', async () => {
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
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    ds[0].resolve();
    ds[2].resolve();
    ds[3].resolve();
    await Promise.all(ps);
    expect(started).toEqual([0, 1, 2, 3]);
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
  });

  it('onIdle waits for everything', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const d = deferred();
    let done = 0;
    q.add(() => d.promise).then(() => done++);
    q.add(() => {
      done++;
    });
    let idle = false;
    const idleP = q.onIdle().then(() => {
      idle = true;
    });
    await Promise.resolve();
    expect(idle).toBe(false);
    d.resolve();
    await idleP;
    expect(done).toBe(2);
  });

  it('onIdle resolves even if tasks fail', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(() => {
      throw new Error('x');
    }).catch(() => {});
    await q.onIdle();
    expect(q.running).toBe(0);
  });
});
