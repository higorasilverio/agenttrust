import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue', () => {
  it('rejects invalid concurrency with RangeError', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity, Number.NaN]) {
      expect(() => createQueue({ concurrency: bad })).toThrow(RangeError);
    }
  });

  it('accepts concurrency of 1 or more', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
    expect(() => createQueue({ concurrency: 10 })).not.toThrow();
  });

  it('returns the result of a task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'hi')).resolves.toBe('hi');
  });

  it('rejects with the error of a failing task', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
  });

  it('turns a synchronous throw into a rejection', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('sync');
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('never runs more than `concurrency` tasks at once', async () => {
    const concurrency = 3;
    const q = createQueue({ concurrency });
    let active = 0;
    let maxActive = 0;

    const tasks = Array.from({ length: 20 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await tick();
        active--;
        return i;
      }),
    );

    const results = await Promise.all(tasks);
    expect(maxActive).toBe(concurrency);
    expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const gates = Array.from({ length: 6 }, () => deferred());

    const promises = gates.map((g, i) =>
      q.add(() => {
        started.push(i);
        return g.promise;
      }),
    );

    expect(started).toEqual([0, 1]);
    gates[0].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    gates[1].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2, 3]);

    gates.forEach((g) => g.resolve());
    await Promise.all(promises);
    expect(started).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('a failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(() => 1),
      q.add(() => {
        throw new Error('bad');
      }),
      q.add(async () => 3),
    ]);
    expect(results[0]).toEqual({ status: 'fulfilled', value: 1 });
    expect(results[1].status).toBe('rejected');
    expect(results[2]).toEqual({ status: 'fulfilled', value: 3 });
  });

  it('running and pending reflect the current state', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = Array.from({ length: 4 }, () => deferred());
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);

    const promises = gates.map((g) => q.add(() => g.promise));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);

    gates[0].resolve();
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);

    gates.forEach((g) => g.resolve());
    await Promise.all(promises);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('onIdle resolves immediately when the queue is empty', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('onIdle waits until all tasks, including failed ones, are finished', async () => {
    const q = createQueue({ concurrency: 2 });
    let done = 0;
    const gate = deferred();

    const p1 = q.add(async () => {
      await gate.promise;
      done++;
    });
    const p2 = q.add(() => {
      throw new Error('x');
    });
    const p3 = q.add(async () => {
      await tick();
      done++;
    });
    p1.catch(() => {});
    p2.catch(() => {});
    p3.catch(() => {});

    let idle = false;
    const idlePromise = q.onIdle().then(() => {
      idle = true;
    });

    await tick();
    expect(idle).toBe(false);

    gate.resolve();
    await idlePromise;
    expect(idle).toBe(true);
    expect(done).toBe(2);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('tasks added while running are included before onIdle resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: string[] = [];

    q.add(async () => {
      await tick();
      order.push('first');
      q.add(async () => {
        await tick();
        order.push('nested');
      });
    });

    await q.onIdle();
    expect(order).toEqual(['first', 'nested']);
  });

  it('a task that is added without a free slot does not run before one is available', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    let ran = false;
    q.add(() => gate.promise);
    const p = q.add(() => {
      ran = true;
    });
    await tick();
    expect(ran).toBe(false);
    gate.resolve();
    await p;
    expect(ran).toBe(true);
  });
});
