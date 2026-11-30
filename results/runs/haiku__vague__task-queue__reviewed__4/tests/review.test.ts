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

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createQueue: concurrency validation', () => {
  it.each([0, -1, 1.5, NaN, '2', null, undefined])(
    'throws RangeError for invalid concurrency %s',
    (value) => {
      expect(() => createQueue({ concurrency: value as any })).toThrow(RangeError);
    },
  );

  it('accepts concurrency 1 without throwing', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('createQueue: concurrency limit', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const queue = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;
    const tasks = Array.from({ length: 10 }, (_, i) =>
      queue.add(async () => {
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

  it('actually uses the available slots (runs `concurrency` tasks in parallel)', async () => {
    const queue = createQueue({ concurrency: 3 });
    const gates = [deferred(), deferred(), deferred(), deferred()];
    let started = 0;
    for (let i = 0; i < 4; i++) {
      queue.add(async () => {
        started++;
        await gates[i].promise;
      });
    }
    await tick();
    expect(started).toBe(3);
    gates.forEach((g) => g.resolve());
  });
});

describe('createQueue: ordering', () => {
  it('starts tasks in the order they were added (concurrency 1, varying durations)', async () => {
    const queue = createQueue({ concurrency: 1 });
    const startOrder: number[] = [];
    const durations = [30, 1, 15, 0, 5];
    const tasks = durations.map((d, i) =>
      queue.add(async () => {
        startOrder.push(i);
        await new Promise((r) => setTimeout(r, d));
        return i;
      }),
    );
    await Promise.all(tasks);
    expect(startOrder).toEqual([0, 1, 2, 3, 4]);
  });

  it('starts tasks in FIFO order with concurrency 2', async () => {
    const queue = createQueue({ concurrency: 2 });
    const startOrder: number[] = [];
    const tasks = [40, 5, 20, 1, 10, 0].map((d, i) =>
      queue.add(async () => {
        startOrder.push(i);
        await new Promise((r) => setTimeout(r, d));
      }),
    );
    await Promise.all(tasks);
    expect(startOrder).toEqual([0, 1, 2, 3, 4, 5]);
  });
});

describe('createQueue: results and errors', () => {
  it('resolves add() with the value the task returned', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(async () => 42)).resolves.toBe(42);
  });

  it('supports synchronous tasks and resolves with their value', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(() => 'sync')).resolves.toBe('sync');
  });

  it('rejects add() with the error the task threw', async () => {
    const queue = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(queue.add(async () => { throw err; })).rejects.toBe(err);
  });

  it('turns a synchronous throw into a rejection instead of throwing from add()', async () => {
    const queue = createQueue({ concurrency: 2 });
    const err = new Error('sync boom');
    let thrown: unknown = null;
    let promise: Promise<unknown> | undefined;
    try {
      promise = queue.add(() => {
        throw err;
      });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeNull();
    await expect(promise).rejects.toBe(err);
  });
});

describe('createQueue: failure isolation', () => {
  it('a failing task does not stop the other tasks from resolving', async () => {
    const queue = createQueue({ concurrency: 2 });
    const results = await Promise.allSettled([
      queue.add(async () => 'a'),
      queue.add(async () => { throw new Error('x'); }),
      queue.add(async () => 'c'),
      queue.add(async () => 'd'),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled', 'fulfilled']);
    expect((results[0] as PromiseFulfilledResult<string>).value).toBe('a');
    expect((results[2] as PromiseFulfilledResult<string>).value).toBe('c');
    expect((results[3] as PromiseFulfilledResult<string>).value).toBe('d');
  });

  it('a failing task frees its slot so waiting tasks still run (concurrency 1)', async () => {
    const queue = createQueue({ concurrency: 1 });
    const failing = queue.add(async () => { throw new Error('fail'); });
    const after = queue.add(async () => 'ran');
    await expect(failing).rejects.toThrow('fail');
    await expect(after).resolves.toBe('ran');
  });
});

describe('createQueue: onIdle', () => {
  it('resolves immediately when the queue is already idle', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running and pending tasks have finished', async () => {
    const queue = createQueue({ concurrency: 1 });
    const finished: number[] = [];
    for (let i = 0; i < 4; i++) {
      queue.add(async () => {
        await new Promise((r) => setTimeout(r, 5));
        finished.push(i);
      });
    }
    await queue.onIdle();
    expect(finished).toEqual([0, 1, 2, 3]);
  });

  it('resolves after tasks fail too (failures count as finished)', async () => {
    const queue = createQueue({ concurrency: 2 });
    queue.add(async () => { throw new Error('nope'); }).catch(() => {});
    queue.add(async () => { await new Promise((r) => setTimeout(r, 5)); });
    await expect(queue.onIdle()).resolves.toBeUndefined();
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });
});

describe('createQueue: running and pending metrics', () => {
  it('reports running and pending counts while tasks are blocked', async () => {
    const queue = createQueue({ concurrency: 2 });
    const gates = Array.from({ length: 5 }, () => deferred());
    const promises = gates.map((g) => queue.add(() => g.promise));
    await tick();
    expect(queue.running).toBe(2);
    expect(queue.pending).toBe(3);
    gates.forEach((g) => g.resolve());
    await Promise.all(promises);
  });

  it('pending is 0 and running is 0 once everything has finished', async () => {
    const queue = createQueue({ concurrency: 2 });
    await Promise.all([1, 2, 3].map((n) => queue.add(async () => n)));
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  it('running drops to 0 by the time the caller receives its result', async () => {
    const queue = createQueue({ concurrency: 1 });
    await queue.add(async () => 'done');
    expect(queue.running).toBe(0);
  });

  it('pending decreases as waiting tasks move into slots', async () => {
    const queue = createQueue({ concurrency: 1 });
    const g1 = deferred();
    const g2 = deferred();
    const p1 = queue.add(() => g1.promise);
    const p2 = queue.add(() => g2.promise);
    await tick();
    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(1);
    g1.resolve();
    await p1;
    await tick();
    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(0);
    g2.resolve();
    await p2;
  });
});
