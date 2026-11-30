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

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue: validation', () => {
  it.each([0, -1, 1.5, NaN])('throws RangeError for invalid concurrency %s', (concurrency) => {
    expect(() => createQueue({ concurrency })).toThrow(RangeError);
  });

  it('accepts a concurrency of 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('createQueue: results', () => {
  it('resolves add() with the value returned by the task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
  });

  it('resolves add() with the value of an async task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(async () => 'done')).resolves.toBe('done');
  });

  it('rejects add() with the error thrown by the task', async () => {
    const q = createQueue({ concurrency: 2 });
    const boom = new Error('boom');
    await expect(q.add(() => { throw boom; })).rejects.toBe(boom);
  });

  it('rejects add() with the error of a rejected async task', async () => {
    const q = createQueue({ concurrency: 2 });
    const boom = new Error('async boom');
    await expect(q.add(async () => { throw boom; })).rejects.toBe(boom);
  });
});

describe('createQueue: concurrency limit', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const q = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;
    const makeTask = () => async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await flush();
      await flush();
      active--;
    };
    await Promise.all(Array.from({ length: 10 }, () => q.add(makeTask())));
    expect(maxActive).toBe(2);
  });

  it('runs tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    const promises = [1, 2, 3, 4].map((n) =>
      q.add(async () => {
        await flush();
        order.push(n);
      }),
    );
    await Promise.all(promises);
    expect(order).toEqual([1, 2, 3, 4]);
  });

  it('starts a waiting task as soon as a slot frees up', async () => {
    const q = createQueue({ concurrency: 1 });
    const first = deferred();
    let secondStarted = false;
    q.add(() => first.promise);
    q.add(() => {
      secondStarted = true;
    });
    await flush();
    expect(secondStarted).toBe(false);
    first.resolve();
    await flush();
    expect(secondStarted).toBe(true);
  });
});

describe('createQueue: failures are isolated', () => {
  it('a failing task does not stop the other tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const failing = q.add(() => { throw new Error('nope'); });
    const ok = q.add(() => 'fine');
    await expect(failing).rejects.toThrow('nope');
    await expect(ok).resolves.toBe('fine');
  });

  it('a failing task frees its slot so the queue keeps moving', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(async () => { throw new Error('x'); }),
      q.add(async () => 'b'),
      q.add(async () => { throw new Error('y'); }),
      q.add(async () => 'd'),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'rejected', 'fulfilled']);
  });
});

describe('createQueue: onIdle', () => {
  it('resolves immediately when nothing was added', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running and pending tasks finish', async () => {
    const q = createQueue({ concurrency: 1 });
    let done = 0;
    q.add(async () => { await flush(); done++; });
    q.add(async () => { await flush(); done++; });
    q.add(async () => { await flush(); done++; });
    await q.onIdle();
    expect(done).toBe(3);
  });

  it('resolves after failed tasks too', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(async () => { throw new Error('x'); }).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});

describe('createQueue: running and pending', () => {
  it('starts at zero for both', () => {
    const q = createQueue({ concurrency: 2 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('reports running and pending counts while tasks are in flight', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [deferred(), deferred(), deferred(), deferred()];
    gates.forEach((g) => q.add(() => g.promise));
    await flush();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);

    gates[0].resolve();
    await flush();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);

    gates.forEach((g) => g.resolve());
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});
