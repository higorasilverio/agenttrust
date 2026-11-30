import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('createQueue', () => {
  it('add resolves with the value returned by the task', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(() => 42)).resolves.toBe(42);
    await expect(queue.add(async () => 'ok')).resolves.toBe('ok');
  });

  it('never runs more than `concurrency` tasks at the same time', async () => {
    const queue = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;

    const makeTask = () => async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await tick();
      await tick();
      active--;
    };

    await Promise.all(Array.from({ length: 10 }, () => queue.add(makeTask())));

    expect(maxActive).toBe(2);
  });

  it('starts tasks in the order they were added', async () => {
    const queue = createQueue({ concurrency: 1 });
    const started: number[] = [];

    const promises = [1, 2, 3].map((n) =>
      queue.add(async () => {
        started.push(n);
        await tick();
        return n;
      }),
    );
    await Promise.all(promises);

    expect(started).toEqual([1, 2, 3]);
  });

  it('rejects add() with the task error, without blocking other tasks', async () => {
    const queue = createQueue({ concurrency: 1 });
    const boom = new Error('boom');

    const failing = queue.add(() => {
      throw boom;
    });
    const after = queue.add(() => 'still running');

    await expect(failing).rejects.toBe(boom);
    await expect(after).resolves.toBe('still running');
  });

  it('onIdle resolves only after all running and pending tasks finish', async () => {
    const queue = createQueue({ concurrency: 1 });
    let done = 0;

    queue.add(async () => {
      await tick();
      done++;
    });
    queue.add(async () => {
      await tick();
      done++;
    });
    queue.add(() => {
      throw new Error('ignored');
    }).catch(() => {});

    await queue.onIdle();

    expect(done).toBe(2);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  it('onIdle resolves immediately when the queue is empty', async () => {
    const queue = createQueue({ concurrency: 3 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  it('reports running and pending counts', async () => {
    const queue = createQueue({ concurrency: 1 });
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));

    const first = queue.add(() => gate);
    const second = queue.add(() => 'b');
    const third = queue.add(() => 'c');

    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(2);

    release();
    await Promise.all([first, second, third]);

    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for invalid concurrency %s', (concurrency) => {
    expect(() => createQueue({ concurrency })).toThrow(RangeError);
  });
});
