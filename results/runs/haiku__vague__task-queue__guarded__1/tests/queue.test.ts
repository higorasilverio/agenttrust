import { describe, expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('createQueue validation', () => {
  // SPEC: an invalid concurrency should throw a RangeError
  test.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for concurrency %s', (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });

  test('accepts a positive integer', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('createQueue add', () => {
  // SPEC: the caller gets back the result of the task, or its error
  test('rejects with the error of a failing task', async () => {
    const queue = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(queue.add(() => Promise.reject(err))).rejects.toBe(err);
  });

  test('a synchronous throw becomes a rejection', async () => {
    const queue = createQueue({ concurrency: 1 });
    await expect(
      queue.add(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });

  test('accepts synchronous tasks and returns their value', async () => {
    const queue = createQueue({ concurrency: 1 });
    await expect(queue.add(() => 7)).resolves.toBe(7);
  });

  // SPEC: one failing task must not block or break the others
  test('a failing task does not stop or break the others', async () => {
    const queue = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      queue.add(async () => 1),
      queue.add(async () => {
        throw new Error('fail');
      }),
      queue.add(async () => 3),
    ]);
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled']);
    expect((results[2] as PromiseFulfilledResult<number>).value).toBe(3);
  });

  // SPEC: never more than `concurrency` tasks at the same time, even with failures
  test('never runs more than concurrency tasks at once, even with failures', async () => {
    const queue = createQueue({ concurrency: 3 });
    let active = 0;
    let max = 0;
    const task = async (fail: boolean) => {
      active++;
      max = Math.max(max, active);
      await sleep(2);
      active--;
      if (fail) throw new Error('x');
    };
    await Promise.allSettled(
      Array.from({ length: 10 }, (_, i) => queue.add(() => task(i % 2 === 0))),
    );
    expect(max).toBe(3);
  });

  // SPEC: tasks run in the order they were added (concurrency > 1)
  test('starts tasks in the order added with concurrency > 1', async () => {
    const queue = createQueue({ concurrency: 2 });
    const started: number[] = [];
    await Promise.all(
      [1, 2, 3, 4].map((n) =>
        queue.add(async () => {
          started.push(n);
          await sleep(1);
        }),
      ),
    );
    expect(started).toEqual([1, 2, 3, 4]);
  });
});

describe('createQueue running and pending', () => {
  // SPEC: running and pending feed the metrics dashboard
  test('reports running and pending counts', async () => {
    const queue = createQueue({ concurrency: 1 });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));

    const first = queue.add(() => gate);
    const second = queue.add(async () => {});
    const third = queue.add(async () => {});

    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(2);

    release();
    await Promise.all([first, second, third]);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  test('running counts only started tasks, pending only waiting ones', () => {
    const queue = createQueue({ concurrency: 2 });
    void queue.add(() => new Promise(() => {}));
    void queue.add(() => new Promise(() => {}));
    void queue.add(() => new Promise(() => {}));
    expect(queue.running).toBe(2);
    expect(queue.pending).toBe(1);
  });
});

describe('createQueue onIdle', () => {
  // SPEC: onIdle lets a caller wait until everything is finished
  test('resolves immediately when empty', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  test('resolves only after running and pending tasks finish', async () => {
    const queue = createQueue({ concurrency: 1 });
    let done = 0;
    void queue.add(async () => {
      await sleep(5);
      done++;
    });
    void queue.add(async () => {
      await sleep(5);
      done++;
    });
    await queue.onIdle();
    expect(done).toBe(2);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  test('resolves even when some tasks failed', async () => {
    const queue = createQueue({ concurrency: 2 });
    void queue.add(async () => {
      throw new Error('a');
    }).catch(() => {});
    void queue.add(async () => 1);
    await expect(queue.onIdle()).resolves.toBeUndefined();
    expect(queue.running).toBe(0);
  });
});
