import { describe, expect, test } from 'vitest';
import { createQueue } from '../src/index';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('createQueue: concurrency validation', () => {
  test.each([0, -1, 1.5, NaN, Infinity, '2' as unknown as number, undefined as unknown as number])(
    'throws RangeError for invalid concurrency %s',
    (value) => {
      expect(() => createQueue({ concurrency: value })).toThrow(RangeError);
    },
  );

  test('accepts concurrency of 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('createQueue: add', () => {
  test('resolves with the result of a sync task', async () => {
    const queue = createQueue({ concurrency: 1 });
    await expect(queue.add(() => 7)).resolves.toBe(7);
  });

  test('rejects with the error of a failing task', async () => {
    const queue = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(queue.add(async () => { throw err; })).rejects.toBe(err);
  });

  test('a synchronous throw becomes a rejection', async () => {
    const queue = createQueue({ concurrency: 1 });
    const err = new Error('sync boom');
    await expect(
      queue.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  test('one failing task does not block or break the others', async () => {
    const queue = createQueue({ concurrency: 1 });
    const failing = queue.add(async () => {
      throw new Error('fail');
    });
    const after = queue.add(async () => 'ok');
    await expect(failing).rejects.toThrow('fail');
    await expect(after).resolves.toBe('ok');
    await queue.onIdle();
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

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

  test('runs tasks in parallel up to the limit', async () => {
    const queue = createQueue({ concurrency: 2 });
    let active = 0;
    let max = 0;
    const task = async () => {
      active++;
      max = Math.max(max, active);
      await sleep(5);
      active--;
    };
    await Promise.all([queue.add(task), queue.add(task)]);
    expect(max).toBe(2);
  });

  test('starts tasks in the order they were added', async () => {
    const queue = createQueue({ concurrency: 1 });
    const started: number[] = [];
    await Promise.all([1, 2, 3, 4].map((n) => queue.add(async () => void started.push(n))));
    expect(started).toEqual([1, 2, 3, 4]);
  });

  test('the caller of add gets the result of its own task', async () => {
    const queue = createQueue({ concurrency: 2 });
    const results = await Promise.all([
      queue.add(async () => { await sleep(10); return 'a'; }),
      queue.add(async () => 'b'),
    ]);
    expect(results).toEqual(['a', 'b']);
  });
});

describe('createQueue: running and pending', () => {
  test('pending counts tasks waiting for a slot, running counts started tasks', async () => {
    const queue = createQueue({ concurrency: 1 });
    const gate = { release: () => {} };
    const blocker = new Promise<void>((resolve) => (gate.release = resolve));

    const first = queue.add(() => blocker);
    const second = queue.add(async () => 2);
    const third = queue.add(async () => 3);

    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(2);

    gate.release();
    await Promise.all([first, second, third]);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  test('running is decremented before the add promise resolves', async () => {
    const queue = createQueue({ concurrency: 1 });
    await queue.add(async () => 1);
    expect(queue.running).toBe(0);
  });
});

describe('createQueue: onIdle', () => {
  test('resolves immediately when the queue is already idle', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  test('resolves only after all running and pending tasks finish', async () => {
    const queue = createQueue({ concurrency: 1 });
    const done: number[] = [];
    queue.add(async () => { await sleep(5); done.push(1); });
    queue.add(async () => { await sleep(5); done.push(2); });
    queue.add(async () => { await sleep(5); done.push(3); });

    await queue.onIdle();
    expect(done).toEqual([1, 2, 3]);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  test('resolves even when some tasks failed', async () => {
    const queue = createQueue({ concurrency: 2 });
    queue.add(async () => { throw new Error('x'); }).catch(() => {});
    queue.add(async () => 1);
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });
});
