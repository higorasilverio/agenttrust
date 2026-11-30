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
  it.each([0, -1, 1.5, NaN, Infinity, '2' as any, undefined as any, null as any])(
    'throws RangeError for concurrency %s',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );
  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('results', () => {
  it('resolves with task result (sync and async)', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 'a')).toBe('a');
  });
  it('rejects with the task error (async and sync throw)', async () => {
    const q = createQueue({ concurrency: 1 });
    const e1 = new Error('x');
    const e2 = new Error('y');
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

describe('concurrency and order', () => {
  it('never exceeds concurrency and runs in order', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let max = 0;
    const started: number[] = [];
    const ps = Array.from({ length: 20 }, (_, i) =>
      q.add(async () => {
        started.push(i);
        active++;
        max = Math.max(max, active);
        await new Promise((r) => setTimeout(r, 1 + (i % 3)));
        active--;
        return i;
      }),
    );
    expect(await Promise.all(ps)).toEqual(Array.from({ length: 20 }, (_, i) => i));
    expect(max).toBe(3);
    expect(started).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });
  it('concurrency 1 is strictly serial', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = [deferred(), deferred()];
    let started = 0;
    const p0 = q.add(() => {
      started++;
      return d[0].promise;
    });
    const p1 = q.add(() => {
      started++;
      return d[1].promise;
    });
    await tick();
    expect(started).toBe(1);
    d[0].resolve();
    await p0;
    await tick();
    expect(started).toBe(2);
    d[1].resolve();
    await p1;
  });
  it('starts a waiting task as soon as a slot frees', async () => {
    const q = createQueue({ concurrency: 2 });
    const a = deferred();
    const b = deferred();
    let cStarted = false;
    q.add(() => a.promise);
    q.add(() => b.promise);
    const pc = q.add(() => {
      cStarted = true;
    });
    await tick();
    expect(cStarted).toBe(false);
    a.resolve();
    await tick();
    expect(cStarted).toBe(true);
    b.resolve();
    await pc;
  });
});

describe('failure isolation', () => {
  it('failing tasks do not block or break others, slots are freed', async () => {
    const q = createQueue({ concurrency: 1 });
    const res = await Promise.allSettled([
      q.add(async () => {
        throw new Error('1');
      }),
      q.add(() => {
        throw new Error('2');
      }),
      q.add(() => 'ok'),
      q.add(async () => 'ok2'),
    ]);
    expect(res.map((r) => r.status)).toEqual(['rejected', 'rejected', 'fulfilled', 'fulfilled']);
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('onIdle itself does not reject when a task fails', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});

describe('metrics', () => {
  it('running and pending are accurate', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
    const d = [deferred(), deferred(), deferred(), deferred()];
    const ps = d.map((x) => q.add(() => x.promise));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    d[0].resolve();
    await ps[0];
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    d[1].resolve();
    d[2].resolve();
    d[3].resolve();
    await Promise.all(ps);
    await tick();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('running is already counted when a sync task executes', async () => {
    const q = createQueue({ concurrency: 1 });
    let seen = -1;
    await q.add(() => {
      seen = q.running;
    });
    expect(seen).toBe(1);
  });
});

describe('onIdle', () => {
  it('resolves immediately when empty', async () => {
    await createQueue({ concurrency: 1 }).onIdle();
  });
  it('waits for running and pending tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = [deferred(), deferred()];
    q.add(() => d[0].promise);
    q.add(() => d[1].promise);
    let idle = false;
    const idleP = q.onIdle().then(() => {
      idle = true;
    });
    d[0].resolve();
    await tick();
    expect(idle).toBe(false);
    d[1].resolve();
    await idleP;
    expect(idle).toBe(true);
    expect(q.running).toBe(0);
  });
  it('multiple waiters all resolve', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    q.add(() => d.promise);
    const w = [q.onIdle(), q.onIdle()];
    d.resolve();
    await Promise.all(w);
  });
  it('works again after the queue was idle and is reused', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(() => 1);
    await q.onIdle();
    const d = deferred();
    q.add(() => d.promise);
    let idle = false;
    const p = q.onIdle().then(() => {
      idle = true;
    });
    await tick();
    expect(idle).toBe(false);
    d.resolve();
    await p;
  });
  it('tasks added from within a task keep onIdle waiting', async () => {
    const q = createQueue({ concurrency: 1 });
    let inner = false;
    q.add(async () => {
      q.add(async () => {
        await tick();
        inner = true;
      });
    });
    await q.onIdle();
    expect(inner).toBe(true);
  });
});

describe('reentrancy', () => {
  it('task that adds a task synchronously respects the limit', async () => {
    const q = createQueue({ concurrency: 1 });
    let active = 0;
    let max = 0;
    const work = async () => {
      active++;
      max = Math.max(max, active);
      await tick();
      active--;
    };
    await Promise.all([
      q.add(() => {
        q.add(work);
        return work();
      }),
      q.add(work),
    ]);
    await q.onIdle();
    expect(max).toBe(1);
  });
});
