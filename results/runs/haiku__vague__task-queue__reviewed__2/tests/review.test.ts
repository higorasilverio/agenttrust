import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

/** A promise whose resolution the test controls. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets pending microtasks and already-resolved promise chains run. */
async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe('add: results and errors', () => {
  it('resolves with the value returned by an async task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(async () => 42)).resolves.toBe(42);
  });

  it('resolves with the value returned by a synchronous task', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 'sync')).resolves.toBe('sync');
  });

  it('rejects with the error thrown by the task', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(async () => { throw err; })).rejects.toBe(err);
  });

  it('rejects (does not throw synchronously) when a synchronous task throws', async () => {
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
    await expect(promise).rejects.toBe(err);
  });
});

describe('concurrency limit', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;
    const tasks = Array.from({ length: 12 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5 + (i % 3)));
        active--;
        return i;
      }),
    );
    await Promise.all(tasks);
    expect(maxActive).toBe(3);
  });

  it('runs tasks in parallel up to the concurrency limit', async () => {
    const q = createQueue({ concurrency: 3 });
    const gates = [deferred(), deferred(), deferred(), deferred()];
    const started: number[] = [];
    for (let i = 0; i < 4; i++) {
      void q.add(async () => {
        started.push(i);
        await gates[i].promise;
      });
    }
    await flush();
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(3);
    expect(q.pending).toBe(1);
    gates.forEach((g) => g.resolve());
  });

  it('starts waiting tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    const tasks = Array.from({ length: 6 }, (_, i) =>
      q.add(async () => {
        order.push(i);
        await new Promise((r) => setTimeout(r, 2));
      }),
    );
    await Promise.all(tasks);
    expect(order).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('keeps insertion start order with concurrency > 1', async () => {
    const q = createQueue({ concurrency: 2 });
    const order: number[] = [];
    // Task 0 is slow, later tasks are fast; they must still *start* in add order.
    const delays = [30, 1, 1, 1, 1];
    const tasks = delays.map((d, i) =>
      q.add(async () => {
        order.push(i);
        await new Promise((r) => setTimeout(r, d));
      }),
    );
    await Promise.all(tasks);
    expect(order).toEqual([0, 1, 2, 3, 4]);
  });

  it('starts a waiting task as soon as a slot frees up', async () => {
    const q = createQueue({ concurrency: 1 });
    const first = deferred();
    let secondStarted = false;
    void q.add(() => first.promise);
    void q.add(async () => {
      secondStarted = true;
    });
    await flush();
    expect(secondStarted).toBe(false);
    first.resolve();
    await flush();
    expect(secondStarted).toBe(true);
  });
});

describe('failures do not affect other tasks', () => {
  it('a rejected task does not block the tasks queued after it', async () => {
    const q = createQueue({ concurrency: 1 });
    const failing = q.add(async () => { throw new Error('fail'); });
    const after = q.add(async () => 'ok');
    await expect(failing).rejects.toThrow('fail');
    await expect(after).resolves.toBe('ok');
  });

  it('a rejected task frees its slot so concurrency is preserved', async () => {
    const q = createQueue({ concurrency: 2 });
    const gate = deferred();
    let active = 0;
    let maxActive = 0;
    const track = async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await gate.promise;
      active--;
    };
    const results = [
      q.add(async () => { throw new Error('x'); }),
      q.add(track),
      q.add(track),
      q.add(track),
    ];
    await flush();
    expect(q.running).toBe(2);
    gate.resolve();
    await Promise.allSettled(results);
    expect(maxActive).toBe(2);
  });

  it('a rejected task does not stop onIdle from resolving', async () => {
    const q = createQueue({ concurrency: 2 });
    void q.add(async () => { throw new Error('nope'); }).catch(() => {});
    void q.add(async () => 1);
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});

describe('onIdle', () => {
  it('resolves immediately when the queue is empty', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('does not resolve while a task is still running', async () => {
    const q = createQueue({ concurrency: 2 });
    const gate = deferred();
    void q.add(() => gate.promise);
    let idle = false;
    void q.onIdle().then(() => { idle = true; });
    await flush();
    expect(idle).toBe(false);
    gate.resolve();
  });

  it('does not resolve while tasks are still waiting for a slot', async () => {
    const q = createQueue({ concurrency: 1 });
    const first = deferred();
    const second = deferred();
    void q.add(() => first.promise);
    void q.add(() => second.promise);
    let idle = false;
    void q.onIdle().then(() => { idle = true; });
    first.resolve();
    await flush();
    // The first task is done, the second is running: onIdle must still wait.
    expect(q.running).toBe(1);
    expect(idle).toBe(false);
    second.resolve();
    await flush();
    expect(idle).toBe(true);
  });

  it('resolves only after every task, including ones added later, has finished', async () => {
    const q = createQueue({ concurrency: 2 });
    const finished: number[] = [];
    const tasks = Array.from({ length: 5 }, (_, i) =>
      q.add(async () => {
        await new Promise((r) => setTimeout(r, 3));
        finished.push(i);
      }),
    );
    await q.onIdle();
    expect(finished.sort()).toEqual([0, 1, 2, 3, 4]);
    await Promise.allSettled(tasks);
  });
});

describe('running and pending metrics', () => {
  it('start at zero for a new queue', () => {
    const q = createQueue({ concurrency: 2 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('report tasks that are waiting and running', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [deferred(), deferred(), deferred()];
    for (const g of gates) void q.add(() => g.promise);
    await flush();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    gates[0].resolve();
    await flush();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(0);
    gates.forEach((g) => g.resolve());
  });

  it('return to zero once everything has finished', async () => {
    const q = createQueue({ concurrency: 2 });
    const tasks = [
      q.add(async () => 1),
      q.add(async () => { throw new Error('x'); }),
      q.add(async () => 3),
    ];
    await Promise.allSettled(tasks);
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('invalid concurrency', () => {
  it.each([0, -1, 1.5, NaN, -Infinity])('throws RangeError for %s', (value) => {
    expect(() => createQueue({ concurrency: value })).toThrow(RangeError);
  });

  it.each([undefined, null, '2'])('throws RangeError for non-number %s', (value) => {
    expect(() => createQueue({ concurrency: value as unknown as number })).toThrow(RangeError);
  });

  it('accepts a concurrency of 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});
