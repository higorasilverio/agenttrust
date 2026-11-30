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
    expect(() => createQueue({ concurrency: 0 })).toThrow(RangeError);
    expect(() => createQueue({ concurrency: -1 })).toThrow(RangeError);
    expect(() => createQueue({ concurrency: 1.5 })).toThrow(RangeError);
    expect(() => createQueue({ concurrency: NaN })).toThrow(RangeError);
    expect(() => createQueue({ concurrency: Infinity })).toThrow(RangeError);
  });

  it('accepts concurrency of 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });

  it('resolves with the task result', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'hi')).resolves.toBe('hi');
  });

  it('rejects with the task error', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(
      q.add(async () => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('turns a synchronous throw into a rejection', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(
      q.add(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });

  it('never runs more than concurrency tasks at once', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;
    const jobs = Array.from({ length: 20 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5 + (i % 4)));
        active--;
        return i;
      }),
    );
    const results = await Promise.all(jobs);
    expect(maxActive).toBe(3);
    expect(results).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    await Promise.all(
      [1, 2, 3, 4].map((n) =>
        q.add(async () => {
          await tick();
          order.push(n);
        }),
      ),
    );
    expect(order).toEqual([1, 2, 3, 4]);
  });

  it('a failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(() => 'a');
    const b = q.add(() => {
      throw new Error('bad');
    });
    const c = q.add(() => 'c');
    await expect(a).resolves.toBe('a');
    await expect(b).rejects.toThrow('bad');
    await expect(c).resolves.toBe('c');
  });

  it('tracks running and pending', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [deferred(), deferred(), deferred()];
    const p = gates.map((g) => q.add(() => g.promise));

    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);

    gates[0].resolve();
    await p[0];
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(0);

    gates[1].resolve();
    gates[2].resolve();
    await Promise.all(p);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('onIdle resolves immediately when nothing is queued', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('onIdle waits until all tasks, including failed ones, are finished', async () => {
    const q = createQueue({ concurrency: 2 });
    let done = 0;
    const gate = deferred();
    q.add(async () => {
      await gate.promise;
      done++;
    });
    q.add(async () => {
      await tick();
      done++;
      throw new Error('ignored');
    }).catch(() => {});
    q.add(async () => {
      await gate.promise;
      done++;
    });

    let idle = false;
    const idlePromise = q.onIdle().then(() => {
      idle = true;
    });

    await tick();
    expect(idle).toBe(false);

    gate.resolve();
    await idlePromise;
    expect(done).toBe(3);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});
