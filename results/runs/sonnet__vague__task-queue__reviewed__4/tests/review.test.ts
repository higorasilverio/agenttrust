import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('validation', () => {
  for (const bad of [0, -1, 1.5, NaN, undefined, null, '2', -Infinity]) {
    it(`throws RangeError for ${String(bad)}`, () => {
      expect(() => createQueue({ concurrency: bad as any })).toThrow(RangeError);
    });
  }
  it('throws RangeError for missing options', () => {
    expect(() => createQueue(undefined as any)).toThrow(RangeError);
  });
  it('accepts valid concurrency', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('results', () => {
  it('resolves with the task result (async and sync)', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(async () => 1)).toBe(1);
    expect(await q.add(() => 2)).toBe(2);
  });
  it('rejects with the task error (async and sync throw)', async () => {
    const q = createQueue({ concurrency: 2 });
    const e1 = new Error('a');
    const e2 = new Error('b');
    await expect(
      q.add(async () => {
        throw e1;
      }),
    ).rejects.toBe(e1);
    await expect(
      q.add(() => {
        throw e2;
      }),
    ).rejects.toBe(e2);
  });
});

describe('concurrency limit and order', () => {
  it('never exceeds concurrency and starts in order', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let max = 0;
    const started: number[] = [];
    const ds = Array.from({ length: 10 }, () => deferred());
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        active++;
        max = Math.max(max, active);
        await d.promise;
        active--;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1, 2]);
    for (let i = 0; i < 10; i++) {
      ds[i].resolve();
      await tick();
    }
    await Promise.all(ps);
    expect(max).toBe(3);
    expect(started).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it('concurrency 1 runs serially in order', async () => {
    const q = createQueue({ concurrency: 1 });
    const log: string[] = [];
    const mk = (n: string, ms: number) =>
      q.add(async () => {
        log.push('s' + n);
        await new Promise((r) => setTimeout(r, ms));
        log.push('e' + n);
      });
    await Promise.all([mk('a', 20), mk('b', 1), mk('c', 1)]);
    expect(log).toEqual(['sa', 'ea', 'sb', 'eb', 'sc', 'ec']);
  });
  it('starts a waiting task as soon as a slot frees', async () => {
    const q = createQueue({ concurrency: 2 });
    const a = deferred();
    const b = deferred();
    let cStarted = false;
    q.add(() => a.promise);
    q.add(() => b.promise);
    q.add(() => {
      cStarted = true;
    });
    await tick();
    expect(cStarted).toBe(false);
    a.resolve();
    await tick();
    expect(cStarted).toBe(true);
  });
  it('a task added from inside a task respects the limit', async () => {
    const q = createQueue({ concurrency: 1 });
    let active = 0;
    let max = 0;
    const work = async () => {
      active++;
      max = Math.max(max, active);
      await tick();
      active--;
    };
    await q.add(async () => {
      await work();
      void q.add(work);
    });
    await q.onIdle();
    expect(max).toBe(1);
  });
});

describe('failures', () => {
  it('failing tasks do not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const ps = [
      q.add(async () => {
        throw new Error('x');
      }),
      q.add(() => {
        throw new Error('y');
      }),
      q.add(async () => 'ok'),
    ];
    const r = await Promise.allSettled(ps);
    expect(r.map((x) => x.status)).toEqual(['rejected', 'rejected', 'fulfilled']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
    expect(await q.add(() => 'later')).toBe('later');
  });
  it('slot is freed after failures (concurrency stays honored)', async () => {
    const q = createQueue({ concurrency: 2 });
    await Promise.allSettled(
      [1, 2, 3, 4].map(() =>
        q.add(async () => {
          throw new Error('x');
        }),
      ),
    );
    let active = 0;
    let max = 0;
    await Promise.all(
      [1, 2, 3, 4, 5].map(() =>
        q.add(async () => {
          active++;
          max = Math.max(max, active);
          await tick();
          active--;
        }),
      ),
    );
    expect(max).toBe(2);
  });
});

describe('metrics', () => {
  it('running and pending reflect state', async () => {
    const q = createQueue({ concurrency: 2 });
    expect([q.running, q.pending]).toEqual([0, 0]);
    const ds = [deferred(), deferred(), deferred(), deferred()];
    const ps = ds.map((d) => q.add(() => d.promise));
    expect([q.running, q.pending]).toEqual([2, 2]);
    ds[0].resolve();
    await ps[0];
    await tick();
    expect([q.running, q.pending]).toEqual([2, 1]);
    ds[1].resolve();
    ds[2].resolve();
    ds[3].resolve();
    await Promise.all(ps);
    await tick();
    expect([q.running, q.pending]).toEqual([0, 0]);
  });
  it('a rejected task is no longer running', async () => {
    const q = createQueue({ concurrency: 1 });
    await q
      .add(async () => {
        throw new Error('x');
      })
      .catch(() => {});
    await tick();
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
    const a = deferred();
    const b = deferred();
    let done = 0;
    q.add(async () => {
      await a.promise;
      done++;
    });
    q.add(async () => {
      await b.promise;
      done++;
    });
    let idle = false;
    const ip = q.onIdle().then(() => {
      idle = true;
    });
    a.resolve();
    await tick();
    expect(idle).toBe(false);
    b.resolve();
    await ip;
    expect(done).toBe(2);
  });
  it('resolves (not rejects) even if tasks failed', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
  it('multiple waiters all resolve, and it can be reused', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = deferred();
    q.add(() => a.promise);
    const w = [q.onIdle(), q.onIdle()];
    a.resolve();
    await Promise.all(w);
    const b = deferred();
    q.add(() => b.promise);
    let idle = false;
    const p = q.onIdle().then(() => {
      idle = true;
    });
    await tick();
    expect(idle).toBe(false);
    b.resolve();
    await p;
  });
});
