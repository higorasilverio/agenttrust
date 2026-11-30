import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createQueue', () => {
  it('throws RangeError for invalid concurrency', () => {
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
    const q = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('never runs more than concurrency tasks at once', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;

    const jobs = Array.from({ length: 10 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await tick();
        await tick();
        active--;
        return i;
      }),
    );

    const results = await Promise.all(jobs);
    expect(maxActive).toBe(3);
    expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const started: number[] = [];

    await Promise.all(
      [1, 2, 3, 4].map((n) =>
        q.add(async () => {
          started.push(n);
          await tick();
        }),
      ),
    );

    expect(started).toEqual([1, 2, 3, 4]);
  });

  it('one failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(() => 'a'),
      q.add(() => {
        throw new Error('fail');
      }),
      q.add(() => 'c'),
    ]);

    expect(results[0]).toEqual({ status: 'fulfilled', value: 'a' });
    expect(results[1].status).toBe('rejected');
    expect(results[2]).toEqual({ status: 'fulfilled', value: 'c' });
  });

  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [deferred(), deferred(), deferred(), deferred()];

    const promises = gates.map((g) => q.add(() => g.promise));

    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);

    gates[0].resolve();
    await tick();
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);

    gates[1].resolve();
    gates[2].resolve();
    gates[3].resolve();
    await Promise.all(promises);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('onIdle resolves once all tasks finish, including failed ones', async () => {
    const q = createQueue({ concurrency: 2 });
    let done = 0;

    q.add(async () => {
      await tick();
      done++;
    }).catch(() => {});
    q.add(() => {
      throw new Error('x');
    }).catch(() => {});
    q.add(async () => {
      await tick();
      await tick();
      done++;
    }).catch(() => {});

    await q.onIdle();
    expect(done).toBe(2);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('onIdle resolves immediately when the queue is already idle', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('accepts synchronous tasks and returns their values', async () => {
    const q = createQueue({ concurrency: 1 });
    const value = await q.add(() => ({ ok: true }));
    expect(value).toEqual({ ok: true });
  });
});
