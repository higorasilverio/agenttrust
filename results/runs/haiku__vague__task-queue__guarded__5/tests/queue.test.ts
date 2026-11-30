import { describe, expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('SPEC: add runs tasks and returns their outcome', () => {
  test('SPEC add returns the task result for sync and async tasks', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(() => 'sync')).resolves.toBe('sync');
    await expect(queue.add(async () => 7)).resolves.toBe(7);
  });

  test('SPEC add rejects with the error thrown by the task', async () => {
    const queue = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(
      queue.add(async () => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  test('SPEC add rejects when a synchronous task throws', async () => {
    const queue = createQueue({ concurrency: 1 });
    const err = new Error('sync boom');
    await expect(
      queue.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
    expect(queue.running).toBe(0);
  });
});

describe('SPEC: concurrency limit and ordering', () => {
  test('SPEC never more than concurrency tasks run at the same time', async () => {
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

  test('SPEC tasks start in the order they were added', async () => {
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
});

describe('SPEC: failures are isolated', () => {
  test('SPEC a failing task does not block or break the others', async () => {
    const queue = createQueue({ concurrency: 1 });
    const failing = queue.add(async () => {
      throw new Error('bad');
    });
    const after = queue.add(async () => 'ok');
    await expect(failing).rejects.toThrow('bad');
    await expect(after).resolves.toBe('ok');
  });

  test('SPEC a failing task does not stop later tasks from running', async () => {
    const queue = createQueue({ concurrency: 2 });
    const results = await Promise.allSettled([
      queue.add(async () => {
        throw new Error('x');
      }),
      queue.add(async () => 1),
      queue.add(async () => 2),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'fulfilled']);
  });
});

describe('SPEC: onIdle', () => {
  test('SPEC onIdle resolves immediately when the queue is empty', async () => {
    const queue = createQueue({ concurrency: 1 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  test('SPEC onIdle waits for running and waiting tasks, including failed ones', async () => {
    const queue = createQueue({ concurrency: 1 });
    let finished = 0;
    void queue.add(async () => {
      await sleep(5);
      finished++;
    });
    void queue
      .add(async () => {
        await sleep(5);
        throw new Error('ignored');
      })
      .catch(() => {});
    void queue.add(async () => {
      await sleep(5);
      finished++;
    });

    await queue.onIdle();
    expect(finished).toBe(2);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });
});

describe('SPEC: running and pending metrics', () => {
  test('SPEC running and pending reflect the current state', async () => {
    const queue = createQueue({ concurrency: 2 });
    const gate: Array<() => void> = [];
    const blocked = () => new Promise<void>((resolve) => gate.push(resolve));

    const p1 = queue.add(blocked);
    const p2 = queue.add(blocked);
    const p3 = queue.add(blocked);
    const p4 = queue.add(blocked);

    expect(queue.running).toBe(2);
    expect(queue.pending).toBe(2);

    gate.shift()!();
    await p1;
    await sleep(0);
    expect(queue.running).toBe(2);
    expect(queue.pending).toBe(1);

    // Release gated tasks one by one; each release may start another waiting task.
    const all = Promise.all([p2, p3, p4]);
    while (true) {
      await sleep(0);
      if (gate.length === 0) break;
      gate.shift()!();
    }
    await all;
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });
});

describe('SPEC: invalid concurrency throws RangeError', () => {
  test.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    'SPEC concurrency %s throws RangeError',
    (concurrency) => {
      expect(() => createQueue({ concurrency })).toThrow(RangeError);
    },
  );

  test('SPEC concurrency 1 is accepted', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});
