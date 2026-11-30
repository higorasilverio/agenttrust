import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('validation', () => {
  for (const bad of [0, -1, 1.5, NaN, Infinity, '2' as any, undefined as any, null as any]) {
    it(`throws RangeError for concurrency ${String(bad)}`, () => {
      expect(() => createQueue({ concurrency: bad })).toThrow(RangeError);
    });
  }
  it('throws RangeError when options missing', () => {
    expect(() => (createQueue as any)()).toThrow(RangeError);
  });
  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('results', () => {
  it('resolves with async task result', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(async () => 42)).toBe(42);
  });
  it('resolves with sync task result', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 'x')).toBe('x');
  });
  it('rejects with async error', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(
      q.add(async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
  it('rejects with sync throw', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(
      q.add(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });
});

describe('concurrency and order', () => {
  it('never exceeds concurrency', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let max = 0;
    const ps = Array.from({ length: 20 }, (_, i) =>
      q.add(async () => {
        active++;
        max = Math.max(max, active);
        await new Promise((r) => setTimeout(r, 2 + (i % 3)));
        active--;
        return i;
      }),
    );
    expect(await Promise.all(ps)).toEqual(Array.from({ length: 20 }, (_, i) => i));
    expect(max).toBe(3);
  });
  it('starts tasks in the order added', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ds = Array.from({ length: 6 }, () => deferred());
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        await d.promise;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1]);
    ds[1].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    ds[0].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2, 3]);
    ds.forEach((d) => d.resolve());
    await Promise.all(ps);
    expect(started).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('starts a task when a slot is free', async () => {
    const q = createQueue({ concurrency: 1 });
    let ran = false;
    const p = q.add(async () => {
      ran = true;
    });
    await tick();
    expect(ran).toBe(true);
    await p;
  });
  it('concurrency 1 runs sync tasks serially in order', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    await Promise.all(
      [1, 2, 3].map((n) =>
        q.add(() => {
          order.push(n);
          return n;
        }),
      ),
    );
    expect(order).toEqual([1, 2, 3]);
  });
});

describe('failure isolation', () => {
  it('failing task does not block others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('a');
    });
    const b = q.add(async () => 'b');
    const c = q.add(() => {
      throw new Error('c');
    });
    const d = q.add(async () => 'd');
    await expect(a).rejects.toThrow('a');
    expect(await b).toBe('b');
    await expect(c).rejects.toThrow('c');
    expect(await d).toBe('d');
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('failures keep slots usable at full concurrency', async () => {
    const q = createQueue({ concurrency: 2 });
    const rs = await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) =>
        q.add(async () => {
          if (i % 2) throw new Error('x');
          return i;
        }),
      ),
    );
    expect(rs.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
  });
  it('rejects with the original error object', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('same');
    await expect(
      q.add(async () => {
        throw err;
      }),
    ).rejects.toBe(err);
  });
  it('non-error rejection values pass through', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(() => Promise.reject('str'))).rejects.toBe('str');
  });
});

describe('running / pending', () => {
  it('reports counts accurately', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
    const ds = Array.from({ length: 5 }, () => deferred());
    const ps = ds.map((d) => q.add(() => d.promise));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    ds[0].resolve();
    await ps[0];
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    ds.forEach((d) => d.resolve());
    await Promise.all(ps);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('counts are correct after a failure', async () => {
    const q = createQueue({ concurrency: 1 });
    await q
      .add(async () => {
        throw new Error('f');
      })
      .catch(() => {});
    expect(q.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when empty', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
  });
  it('waits for running and pending tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const done: number[] = [];
    const d = deferred();
    q.add(async () => {
      await d.promise;
      done.push(1);
    });
    q.add(async () => {
      done.push(2);
    });
    let idle = false;
    const ip = q.onIdle().then(() => {
      idle = true;
    });
    await tick();
    expect(idle).toBe(false);
    d.resolve();
    await ip;
    expect(done).toEqual([1, 2]);
  });
  it('resolves (not rejects) even if tasks fail', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
  it('multiple waiters all resolve', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    q.add(() => d.promise);
    const a = q.onIdle();
    const b = q.onIdle();
    d.resolve();
    await Promise.all([a, b]);
  });
  it('works again after becoming idle', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => 1);
    await q.onIdle();
    const d = deferred();
    q.add(() => d.promise);
    let idle = false;
    const ip = q.onIdle().then(() => {
      idle = true;
    });
    await tick();
    expect(idle).toBe(false);
    d.resolve();
    await ip;
  });
  it('running/pending are 0 when onIdle resolves', async () => {
    const q = createQueue({ concurrency: 2 });
    for (let i = 0; i < 3; i++) q.add(async () => tick());
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('add() results are settled by the time onIdle resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    let settled = false;
    q.add(async () => 1).then(() => {
      settled = true;
    });
    await q.onIdle();
    expect(settled).toBe(true);
  });
});
