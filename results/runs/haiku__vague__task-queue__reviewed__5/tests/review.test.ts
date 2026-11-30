import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

// Requirements taken from SPEC.md (and the types in src/index.ts):
// R1  createQueue({ concurrency }) exists.
// R2  add(task) runs the task when a slot is free.
// R3  Never more than `concurrency` tasks run at the same time.
// R4  Tasks start in the order they were added (FIFO).
// R5  add() resolves with the task's result.
// R6  add() rejects with the task's error.
// R7  A synchronous throw in a task becomes a rejection, not a throw from add().
// R8  A non-promise return value from a task is accepted and resolved.
// R9  A failing task does not block or break the others.
// R10 A failing task frees its slot (concurrency is still respected afterwards).
// R11 onIdle() resolves when nothing is running and nothing is waiting.
// R12 onIdle() resolves immediately when the queue is already idle.
// R13 onIdle() resolves after failed tasks too.
// R14 running = tasks started and not finished yet.
// R15 pending = tasks waiting for a free slot.
// R16 invalid concurrency (0, negative, non-integer, NaN, non-number) throws RangeError.
// R17 a valid concurrency of 1 is accepted.
// R18 a slot is refilled as soon as one task finishes (no waiting for the whole batch).
// R19 With concurrency 1, a task never overlaps with the previous one.
// R20 Each add() promise gets the result of its own task.
// R21 After add() resolves, that task no longer counts as running.

type Gate<T = void> = {
  promise: Promise<T>;
  resolve: (v: T) => void;
  reject: (e: unknown) => void;
};

function gate<T = void>(): Gate<T> {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'R16: throws RangeError for concurrency %s',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );

  it('R16: throws RangeError when concurrency is missing', () => {
    expect(() => createQueue({} as any)).toThrow(RangeError);
  });

  it('R16: throws RangeError when concurrency is a string', () => {
    expect(() => createQueue({ concurrency: '2' as any })).toThrow(RangeError);
  });

  it('R17: accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('createQueue results and errors', () => {
  it('R2/R5: add() runs the task and resolves with its result', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(async () => 42)).resolves.toBe(42);
  });

  it('R5: add() accepts a sync task and resolves with its value', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 'plain' as const)).resolves.toBe('plain');
  });

  it('R6: add() rejects with the error thrown by the task', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(async () => { throw err; })).rejects.toBe(err);
  });

  it('R7: a synchronous throw becomes a rejection, not a throw from add()', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('sync boom');
    let thrown: unknown = undefined;
    let promise: Promise<unknown> | undefined;
    try {
      promise = q.add(() => { throw err; });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeUndefined();
    await expect(promise!).rejects.toBe(err);
  });

  it('R20: each add() promise gets the result of its own task', async () => {
    const q = createQueue({ concurrency: 3 });
    const results = await Promise.all([
      q.add(async () => 'a'),
      q.add(async () => { await flush(); return 'b'; }),
      q.add(async () => 'c'),
    ]);
    expect(results).toEqual(['a', 'b', 'c']);
  });
});

describe('createQueue concurrency and ordering', () => {
  it('R3: never runs more than `concurrency` tasks at the same time', async () => {
    const limit = 3;
    const q = createQueue({ concurrency: limit });
    let inFlight = 0;
    let maxInFlight = 0;
    const tasks = Array.from({ length: 20 }, () =>
      q.add(async () => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await flush();
        await flush();
        inFlight--;
      }),
    );
    await Promise.all(tasks);
    expect(maxInFlight).toBe(limit);
  });

  it('R4: tasks start in the order they were added', async () => {
    const q = createQueue({ concurrency: 2 });
    const startOrder: number[] = [];
    const tasks = Array.from({ length: 8 }, (_, i) =>
      q.add(async () => {
        startOrder.push(i);
        await flush();
      }),
    );
    await Promise.all(tasks);
    expect(startOrder).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('R4: with concurrency 1, tasks run strictly in add order', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: string[] = [];
    await Promise.all([
      q.add(async () => { order.push('a'); await flush(); order.push('a-end'); }),
      q.add(async () => { order.push('b'); await flush(); order.push('b-end'); }),
      q.add(async () => { order.push('c'); }),
    ]);
    expect(order).toEqual(['a', 'a-end', 'b', 'b-end', 'c']);
  });

  it('R19: with concurrency 1, a task never starts before the previous one finished', async () => {
    const q = createQueue({ concurrency: 1 });
    let active = 0;
    let overlap = false;
    const work = async () => {
      active++;
      if (active > 1) overlap = true;
      await flush();
      active--;
    };
    await Promise.all([q.add(work), q.add(work), q.add(work)]);
    expect(overlap).toBe(false);
  });

  it('R18: a freed slot is refilled while other tasks are still running', async () => {
    const q = createQueue({ concurrency: 2 });
    const slow = gate();
    const fastDone = gate();
    let thirdStarted = false;

    q.add(() => slow.promise);
    q.add(async () => { await fastDone.promise; });
    q.add(async () => { thirdStarted = true; });

    fastDone.resolve();
    await flush();
    await flush();
    // The slow task is still running, but the slot of the fast one must be reused.
    expect(thirdStarted).toBe(true);
    slow.resolve();
    await q.onIdle();
  });
});

describe('createQueue failure isolation', () => {
  it('R9: a failing task does not block or break the next tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const first = q.add(async () => { throw new Error('first fails'); });
    const second = q.add(async () => 'second ok');
    await expect(first).rejects.toThrow('first fails');
    await expect(second).resolves.toBe('second ok');
  });

  it('R9: failures do not stop other concurrent tasks from completing', async () => {
    const q = createQueue({ concurrency: 2 });
    const results = await Promise.allSettled([
      q.add(async () => { throw new Error('x'); }),
      q.add(async () => 'ok-1'),
      q.add(async () => { throw new Error('y'); }),
      q.add(async () => 'ok-2'),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'rejected', 'fulfilled']);
    expect((results[1] as PromiseFulfilledResult<string>).value).toBe('ok-1');
    expect((results[3] as PromiseFulfilledResult<string>).value).toBe('ok-2');
  });

  it('R10: after a failure, concurrency is still respected and slots are not lost', async () => {
    const limit = 2;
    const q = createQueue({ concurrency: limit });
    let inFlight = 0;
    let maxInFlight = 0;
    const tasks = Array.from({ length: 6 }, (_, i) =>
      q.add(async () => {
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await flush();
        inFlight--;
        if (i === 0) throw new Error('fail');
      }),
    );
    await Promise.allSettled(tasks);
    expect(maxInFlight).toBe(limit);
    expect(q.running).toBe(0);
  });

  it('R13: onIdle() resolves even when some tasks failed', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(async () => { throw new Error('nope'); }).catch(() => {});
    q.add(async () => 'fine').catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});

describe('createQueue onIdle', () => {
  it('R12: onIdle() resolves immediately when nothing was ever added', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('R11: onIdle() resolves only after all running and waiting tasks finished', async () => {
    const q = createQueue({ concurrency: 1 });
    const finished: number[] = [];
    const tasks = [1, 2, 3].map((n) =>
      q.add(async () => { await flush(); finished.push(n); }),
    );
    await q.onIdle();
    expect(finished).toEqual([1, 2, 3]);
    await Promise.all(tasks);
  });

  it('R11: onIdle() called while tasks are waiting still resolves after all of them', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = gate();
    let lastDone = false;
    q.add(() => g.promise);
    q.add(async () => { lastDone = true; });
    const idle = q.onIdle();
    g.resolve();
    await idle;
    expect(lastDone).toBe(true);
  });
});

describe('createQueue metrics', () => {
  it('R14/R15: with 3 blocked tasks and concurrency 2, running is 2 and pending is 1', () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [gate(), gate(), gate()];
    gates.forEach((g) => q.add(() => g.promise));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    gates.forEach((g) => g.resolve());
  });

  it('R14/R15: an idle queue reports running 0 and pending 0', () => {
    const q = createQueue({ concurrency: 2 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('R15: pending decreases as tasks start', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = gate();
    q.add(() => g.promise);
    q.add(async () => {});
    q.add(async () => {});
    expect(q.pending).toBe(2);
    g.resolve();
    await flush();
    await flush();
    expect(q.pending).toBeLessThanOrEqual(1);
  });

  it('R14/R21: after all tasks finish, running and pending are back to 0', async () => {
    const q = createQueue({ concurrency: 2 });
    await Promise.allSettled([
      q.add(async () => 1),
      q.add(async () => { throw new Error('x'); }),
      q.add(async () => 3),
    ]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('R21: a task that has resolved is no longer counted as running', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => 'done');
    expect(q.running).toBe(0);
  });

  it('R21: a task that has rejected is no longer counted as running', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => { throw new Error('x'); }).catch(() => {});
    expect(q.running).toBe(0);
  });
});
