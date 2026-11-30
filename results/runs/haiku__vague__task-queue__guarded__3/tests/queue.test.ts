import { describe, expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('createQueue: spec requirements', () => {
  // SPEC: "add(task) runs the task when a slot is free"
  test('add runs the task immediately when a slot is free', () => {
    const queue = createQueue({ concurrency: 1 });
    let started = false;
    void queue.add(() => {
      started = true;
    });
    expect(started).toBe(true);
    expect(queue.running).toBe(1);
  });

  // SPEC: "never more than `concurrency` tasks at the same time"
  test('never runs more than concurrency tasks at the same time', async () => {
    const queue = createQueue({ concurrency: 3 });
    let active = 0;
    let max = 0;
    const task = async () => {
      active++;
      max = Math.max(max, active);
      await sleep(5);
      active--;
    };
    await Promise.all(Array.from({ length: 10 }, () => queue.add(task)));
    expect(max).toBe(3);
  });

  // SPEC: "in the order they were added"
  test('waiting tasks start in the order they were added', async () => {
    const queue = createQueue({ concurrency: 2 });
    const started: number[] = [];
    await Promise.all(
      [1, 2, 3, 4, 5].map((n) =>
        queue.add(async () => {
          started.push(n);
          await sleep(2);
        }),
      ),
    );
    expect(started).toEqual([1, 2, 3, 4, 5]);
  });

  // SPEC: "The caller gets back the result of the task"
  test('add resolves with the value returned by the task', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(() => 'sync')).resolves.toBe('sync');
    await expect(queue.add(async () => 42)).resolves.toBe(42);
  });

  // SPEC: "or its error"
  test('add rejects with the error thrown by the task', async () => {
    const queue = createQueue({ concurrency: 2 });
    const boom = new Error('boom');
    await expect(
      queue.add(async () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
  });

  test('a synchronous throw in the task rejects add', async () => {
    const queue = createQueue({ concurrency: 1 });
    const boom = new Error('sync boom');
    await expect(
      queue.add(() => {
        throw boom;
      }),
    ).rejects.toBe(boom);
  });

  // SPEC: "One failing task must not block or break the others"
  test('a failing task does not block or break the others', async () => {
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
    const next = queue.add(async () => 'ok');
    await expect(failing).rejects.toThrow('fail');
    await expect(next).resolves.toBe('ok');
  });

  // SPEC: "onIdle() lets a caller wait until everything is finished"
  test('onIdle resolves only after all running and pending tasks finish', async () => {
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

  test('onIdle resolves right away when the queue is already idle', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  test('onIdle also resolves when tasks fail', async () => {
    const queue = createQueue({ concurrency: 2 });
    void queue.add(async () => {
      throw new Error('x');
    }).catch(() => undefined);
    await queue.onIdle();
    expect(queue.running).toBe(0);
  });

  // SPEC: "running and pending feed our metrics dashboard"
  test('running and pending report live counts', async () => {
    const queue = createQueue({ concurrency: 2 });
    const gates: Array<() => void> = [];
    const blocked = () =>
      new Promise<void>((resolve) => {
        gates.push(resolve);
      });

    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);

    const p = [1, 2, 3, 4].map(() => queue.add(blocked));
    expect(queue.running).toBe(2);
    expect(queue.pending).toBe(2);

    gates[0]();
    await p[0];
    expect(queue.running).toBe(2);
    expect(queue.pending).toBe(1);

    while (gates.length > 0 || queue.running > 0 || queue.pending > 0) {
      gates.shift()?.();
      await sleep(0);
    }
    await Promise.all(p);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  // SPEC: "An invalid `concurrency` should throw a `RangeError`"
  test.each([0, -1, 1.5, NaN, Infinity, -Infinity])(
    'throws RangeError for invalid concurrency %s',
    (concurrency) => {
      expect(() => createQueue({ concurrency })).toThrow(RangeError);
    },
  );

  test('accepts concurrency of 1 as the minimum valid value', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});
