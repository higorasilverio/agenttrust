import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

// Manually-resolved promise so tests control exactly when a task finishes.
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Lets pending microtasks (promise callbacks) run.
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createQueue: results and errors', () => {
  it('add resolves with the value the task returned', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(async () => 42)).resolves.toBe(42);
  });

  it('add resolves with a non-promise return value of a sync task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 'hello')).resolves.toBe('hello');
  });

  it('add rejects with the error the task threw', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(async () => { throw err; })).rejects.toBe(err);
  });

  it('a task that throws synchronously rejects the add promise instead of throwing', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('sync boom');
    let promise: Promise<unknown> | undefined;
    expect(() => {
      promise = q.add(() => { throw err; });
    }).not.toThrow();
    await expect(promise).rejects.toBe(err);
  });
});

describe('createQueue: concurrency limit', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const limit = 3;
    const q = createQueue({ concurrency: limit });
    let active = 0;
    let maxActive = 0;

    const tasks = Array.from({ length: 12 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5 + (i % 4)));
        active--;
        return i;
      }),
    );
    await Promise.all(tasks);

    expect(maxActive).toBe(limit);
  });

  it('with concurrency 1, tasks never overlap', async () => {
    const q = createQueue({ concurrency: 1 });
    let active = 0;
    let maxActive = 0;
    const tasks = Array.from({ length: 5 }, () =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 2));
        active--;
      }),
    );
    await Promise.all(tasks);
    expect(maxActive).toBe(1);
  });

  it('a task added while the queue is full waits for a free slot before starting', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    let secondStarted = false;

    const first = q.add(() => gate.promise);
    const second = q.add(async () => { secondStarted = true; });

    await flush();
    expect(secondStarted).toBe(false);

    gate.resolve();
    await Promise.all([first, second]);
    expect(secondStarted).toBe(true);
  });
});

describe('createQueue: ordering', () => {
  it('starts tasks in the order they were added (concurrency 1)', async () => {
    const q = createQueue({ concurrency: 1 });
    const started: number[] = [];
    await Promise.all(
      [0, 1, 2, 3, 4].map((i) =>
        q.add(async () => { started.push(i); }),
      ),
    );
    expect(started).toEqual([0, 1, 2, 3, 4]);
  });

  it('starts tasks in add order even when later tasks finish first (concurrency 2)', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    // Task 0 is slow, task 1 is fast. Task 2 must still start after task 1 was
    // started, and task 2 must start before task 3, regardless of finish order.
    const slow = deferred();
    q.add(async () => { started.push(0); await slow.promise; });
    q.add(async () => { started.push(1); });
    q.add(async () => { started.push(2); });
    q.add(async () => { started.push(3); });
    await flush();
    slow.resolve();
    await q.onIdle();
    expect(started).toEqual([0, 1, 2, 3]);
  });
});

describe('createQueue: failures do not affect other tasks', () => {
  it('a failing task does not stop later tasks from running', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(async () => { throw new Error('fail'); }),
      q.add(async () => 'ok-1'),
      q.add(async () => 'ok-2'),
    ]);
    expect(results[0].status).toBe('rejected');
    expect(results[1]).toEqual({ status: 'fulfilled', value: 'ok-1' });
    expect(results[2]).toEqual({ status: 'fulfilled', value: 'ok-2' });
  });

  it('a failing task frees its slot so waiting tasks still run at full concurrency', async () => {
    const q = createQueue({ concurrency: 2 });
    const gate = deferred();
    const gate2 = deferred();
    const failing = q.add(async () => { throw new Error('fail'); });
    const blocker = q.add(() => gate.promise);
    const after = q.add(() => gate2.promise);

    await expect(failing).rejects.toThrow('fail');
    await flush();
    // The failed task's slot should be reused by the waiting task, which is
    // still in flight, so both slots are occupied.
    expect(q.running).toBe(2);
    expect(q.pending).toBe(0);

    gate.resolve();
    gate2.resolve();
    await expect(after).resolves.toBeUndefined();
    await blocker;
  });

  it('onIdle still resolves when some tasks failed', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(async () => { throw new Error('a'); }).catch(() => {});
    q.add(async () => 1);
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});

describe('createQueue: running and pending metrics', () => {
  it('running counts tasks that started and have not finished', async () => {
    const q = createQueue({ concurrency: 2 });
    const g1 = deferred();
    const g2 = deferred();
    const p1 = q.add(() => g1.promise);
    const p2 = q.add(() => g2.promise);
    await flush();
    expect(q.running).toBe(2);

    g1.resolve();
    await p1;
    await flush();
    expect(q.running).toBe(1);

    g2.resolve();
    await p2;
    await flush();
    expect(q.running).toBe(0);
  });

  it('pending counts tasks waiting for a slot', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    const a = q.add(() => gate.promise);
    const b = q.add(async () => 1);
    const c = q.add(async () => 2);
    await flush();
    expect(q.running).toBe(1);
    expect(q.pending).toBe(2);

    gate.resolve();
    await Promise.all([a, b, c]);
    expect(q.pending).toBe(0);
    expect(q.running).toBe(0);
  });

  it('running and pending are 0 on a fresh queue', () => {
    const q = createQueue({ concurrency: 3 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('running and pending return to 0 after tasks fail', async () => {
    const q = createQueue({ concurrency: 1 });
    await Promise.allSettled([
      q.add(async () => { throw new Error('x'); }),
      q.add(async () => { throw new Error('y'); }),
    ]);
    await flush();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('createQueue: onIdle', () => {
  it('resolves immediately when the queue is already idle', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running tasks finish', async () => {
    const q = createQueue({ concurrency: 2 });
    const gate = deferred();
    let done = false;
    q.add(async () => { await gate.promise; done = true; });
    const idle = q.onIdle();
    await flush();
    expect(done).toBe(false);
    gate.resolve();
    await idle;
    expect(done).toBe(true);
  });

  it('resolves only after pending (not yet started) tasks also finish', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    let secondDone = false;
    q.add(() => gate.promise);
    q.add(async () => { secondDone = true; });
    const idle = q.onIdle();
    gate.resolve();
    await idle;
    expect(secondDone).toBe(true);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('resolves for multiple callers waiting at the same time', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    q.add(() => gate.promise);
    const a = q.onIdle();
    const b = q.onIdle();
    gate.resolve();
    await expect(Promise.all([a, b])).resolves.toEqual([undefined, undefined]);
  });
});

describe('createQueue: invalid concurrency', () => {
  const invalid: Array<[string, unknown]> = [
    ['zero', 0],
    ['negative', -1],
    ['non-integer', 1.5],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['undefined', undefined],
    ['numeric string', '2'],
  ];

  for (const [label, value] of invalid) {
    it(`throws a RangeError for concurrency = ${label}`, () => {
      expect(() =>
        createQueue({ concurrency: value as number }),
      ).toThrow(RangeError);
    });
  }

  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});
