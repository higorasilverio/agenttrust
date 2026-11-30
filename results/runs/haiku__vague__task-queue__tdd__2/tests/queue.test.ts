import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue validation', () => {
  it('throws RangeError for concurrency 0', () => {
    expect(() => createQueue({ concurrency: 0 })).toThrow(RangeError);
  });

  it('throws RangeError for negative concurrency', () => {
    expect(() => createQueue({ concurrency: -2 })).toThrow(RangeError);
  });

  it('throws RangeError for non-integer concurrency', () => {
    expect(() => createQueue({ concurrency: 1.5 })).toThrow(RangeError);
  });

  it('throws RangeError for NaN concurrency', () => {
    expect(() => createQueue({ concurrency: NaN })).toThrow(RangeError);
  });

  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('add() result', () => {
  it('resolves with the value returned by the task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
  });

  it('resolves with the value of an async task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(async () => 'ok')).resolves.toBe('ok');
  });

  it('rejects with the error thrown by the task', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('rejects with the error of an async task', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('async boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
  });
});

describe('concurrency limit', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;
    const makeTask = () => async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await tick();
      await tick();
      active--;
    };
    await Promise.all(Array.from({ length: 10 }, () => q.add(makeTask())));
    expect(maxActive).toBe(3);
  });

  it('runs tasks in the order they were added', async () => {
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

  it('starts a waiting task as soon as a slot frees up', async () => {
    const q = createQueue({ concurrency: 1 });
    const first = deferred<void>();
    const startedSecond = { value: false };
    q.add(() => first.promise);
    q.add(() => {
      startedSecond.value = true;
    });
    await tick();
    expect(startedSecond.value).toBe(false);
    first.resolve();
    await tick();
    await tick();
    expect(startedSecond.value).toBe(true);
  });
});

describe('failures are isolated', () => {
  it('a failing task does not stop other tasks from running', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(() => {
        throw new Error('bad');
      }),
      q.add(() => 'second'),
      q.add(() => 'third'),
    ]);
    expect(results[0].status).toBe('rejected');
    expect(results[1]).toEqual({ status: 'fulfilled', value: 'second' });
    expect(results[2]).toEqual({ status: 'fulfilled', value: 'third' });
  });

  it('a failing task does not reduce the concurrency slots', async () => {
    const q = createQueue({ concurrency: 2 });
    const gate = deferred<void>();
    const p1 = q.add(() => Promise.reject(new Error('x')));
    const p2 = q.add(() => gate.promise);
    const p3 = q.add(() => 'late');
    await expect(p1).rejects.toThrow('x');
    await tick();
    await expect(p3).resolves.toBe('late');
    gate.resolve();
    await expect(p2).resolves.toBeUndefined();
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred<void>();
    q.add(() => gate.promise);
    q.add(() => 'b');
    q.add(() => 'c');
    await tick();
    expect(q.running).toBe(1);
    expect(q.pending).toBe(2);
    gate.resolve();
    await tick();
    await tick();
    await tick();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('starts with zero running and zero pending', () => {
    const q = createQueue({ concurrency: 4 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('onIdle()', () => {
  it('resolves immediately when the queue is empty', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running and pending tasks finish', async () => {
    const q = createQueue({ concurrency: 1 });
    let done = 0;
    q.add(async () => {
      await tick();
      done++;
    });
    q.add(async () => {
      await tick();
      done++;
    });
    await q.onIdle();
    expect(done).toBe(2);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('resolves even when some tasks failed', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(() => {
      throw new Error('nope');
    }).catch(() => {});
    q.add(() => 1);
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});
