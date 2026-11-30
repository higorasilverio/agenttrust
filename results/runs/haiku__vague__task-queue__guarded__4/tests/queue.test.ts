import { describe, expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// A deferred promise we can resolve from the outside.
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createQueue: construction', () => {
  // SPEC: "An invalid `concurrency` should throw a `RangeError`."
  test.each([0, -1, 1.5, NaN, Infinity, -Infinity])('throws RangeError for concurrency %s', (value) => {
    expect(() => createQueue({ concurrency: value })).toThrow(RangeError);
  });

  test('accepts a positive integer concurrency', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
    expect(() => createQueue({ concurrency: 10 })).not.toThrow();
  });
});

describe('createQueue: add', () => {
  // SPEC: "The caller gets back the result of the task, or its error."
  test('resolves with the result of the task', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(async () => 42)).resolves.toBe(42);
  });

  test('resolves with the result of a synchronous task', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(() => 'sync')).resolves.toBe('sync');
  });

  test('rejects with the error thrown by the task', async () => {
    const queue = createQueue({ concurrency: 2 });
    const error = new Error('boom');
    await expect(queue.add(async () => { throw error; })).rejects.toBe(error);
  });

  test('rejects with the error thrown synchronously by the task', async () => {
    const queue = createQueue({ concurrency: 2 });
    const error = new Error('sync boom');
    await expect(
      queue.add(() => {
        throw error;
      }),
    ).rejects.toBe(error);
  });
});

describe('createQueue: concurrency limit', () => {
  // SPEC: "never more than `concurrency` tasks at the same time"
  test('never runs more tasks at once than the limit', async () => {
    const queue = createQueue({ concurrency: 2 });
    let active = 0;
    let max = 0;
    const task = async () => {
      active++;
      max = Math.max(max, active);
      await sleep(5);
      active--;
    };

    await Promise.all([queue.add(task), queue.add(task), queue.add(task), queue.add(task)]);
    expect(max).toBe(2);
  });

  // SPEC: "runs the task when a slot is free"
  test('starts a waiting task as soon as a slot frees up', async () => {
    const queue = createQueue({ concurrency: 1 });
    const first = deferred();
    let secondStarted = false;

    const p1 = queue.add(() => first.promise);
    const p2 = queue.add(async () => {
      secondStarted = true;
    });

    await sleep(0);
    expect(secondStarted).toBe(false);
    first.resolve();
    await Promise.all([p1, p2]);
    expect(secondStarted).toBe(true);
  });
});

describe('createQueue: ordering', () => {
  // SPEC: "in the order they were added"
  test('tasks start in the order they were added', async () => {
    const queue = createQueue({ concurrency: 1 });
    const started: number[] = [];
    await Promise.all([1, 2, 3].map((n) => queue.add(async () => void started.push(n))));
    expect(started).toEqual([1, 2, 3]);
  });

  test('with a higher limit, the first tasks still start first', async () => {
    const queue = createQueue({ concurrency: 2 });
    const started: number[] = [];
    await Promise.all([1, 2, 3, 4].map((n) => queue.add(async () => void started.push(n))));
    expect(started).toEqual([1, 2, 3, 4]);
  });
});

describe('createQueue: failure isolation', () => {
  // SPEC: "One failing task must not block or break the others."
  test('a rejected task does not stop the others from running', async () => {
    const queue = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      queue.add(async () => 'a'),
      queue.add(async () => {
        throw new Error('fail');
      }),
      queue.add(async () => 'c'),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    expect(results[0]).toEqual({ status: 'fulfilled', value: 'a' });
    expect(results[2]).toEqual({ status: 'fulfilled', value: 'c' });
  });

  test('a failing task frees its slot so the queue keeps moving', async () => {
    const queue = createQueue({ concurrency: 1 });
    const failing = queue.add(async () => {
      throw new Error('fail');
    });
    const after = queue.add(async () => 'ok');
    await expect(failing).rejects.toThrow('fail');
    await expect(after).resolves.toBe('ok');
  });
});

describe('createQueue: onIdle', () => {
  // SPEC: "`onIdle()` lets a caller wait until everything is finished."
  test('resolves immediately when nothing was added', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  test('resolves only after all running and pending tasks finish', async () => {
    const queue = createQueue({ concurrency: 1 });
    const done: string[] = [];
    queue.add(async () => {
      await sleep(5);
      done.push('a');
    });
    queue.add(async () => {
      await sleep(5);
      done.push('b');
    });

    await queue.onIdle();
    expect(done).toEqual(['a', 'b']);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  test('resolves even when some tasks fail', async () => {
    const queue = createQueue({ concurrency: 2 });
    queue.add(async () => {
      throw new Error('fail');
    }).catch(() => undefined);
    queue.add(async () => 'ok');

    await expect(queue.onIdle()).resolves.toBeUndefined();
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });
});

describe('createQueue: running and pending', () => {
  // SPEC: "`running` and `pending` feed our metrics dashboard."
  test('running counts started tasks that have not finished', async () => {
    const queue = createQueue({ concurrency: 2 });
    const gate = deferred();
    const p1 = queue.add(() => gate.promise);
    const p2 = queue.add(() => gate.promise);
    await sleep(0);
    expect(queue.running).toBe(2);
    gate.resolve();
    await Promise.all([p1, p2]);
    expect(queue.running).toBe(0);
  });

  test('pending counts tasks waiting for a free slot', async () => {
    const queue = createQueue({ concurrency: 1 });
    const gate = deferred();
    const p1 = queue.add(() => gate.promise);
    const p2 = queue.add(async () => 'b');
    const p3 = queue.add(async () => 'c');
    await sleep(0);
    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(2);
    gate.resolve();
    await Promise.all([p1, p2, p3]);
    expect(queue.pending).toBe(0);
  });

  test('running and pending are read-only from the outside', () => {
    const queue = createQueue({ concurrency: 1 });
    expect(() => {
      (queue as unknown as { running: number }).running = 5;
    }).toThrow();
    expect(queue.running).toBe(0);
  });
});
