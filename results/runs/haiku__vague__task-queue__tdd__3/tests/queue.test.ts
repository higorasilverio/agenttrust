import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for concurrency %s', (concurrency) => {
    expect(() => createQueue({ concurrency })).toThrow(RangeError);
  });

  it('accepts a concurrency of 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

const deferred = <T = void>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => (resolve = res));
  return { promise, resolve };
};

describe('concurrency limit and order', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const queue = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;
    const work = () =>
      queue.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
      });

    await Promise.all([work(), work(), work(), work(), work()]);
    expect(maxActive).toBe(2);
  });

  it('starts waiting tasks in the order they were added', async () => {
    const queue = createQueue({ concurrency: 1 });
    const started: number[] = [];
    const tasks = [1, 2, 3].map((n) =>
      queue.add(async () => {
        started.push(n);
        await new Promise((r) => setTimeout(r, 1));
      }),
    );

    await Promise.all(tasks);
    expect(started).toEqual([1, 2, 3]);
  });

  it('starts a waiting task as soon as a slot frees up', async () => {
    const queue = createQueue({ concurrency: 1 });
    const gate = deferred();
    let secondStarted = false;

    const first = queue.add(() => gate.promise);
    const second = queue.add(() => {
      secondStarted = true;
    });

    await new Promise((r) => setTimeout(r, 5));
    expect(secondStarted).toBe(false);

    gate.resolve();
    await first;
    await second;
    expect(secondStarted).toBe(true);
  });
});

describe('running and pending', () => {
  it('reports zero running and pending for a new queue', () => {
    const queue = createQueue({ concurrency: 2 });
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  it('counts started tasks as running and waiting tasks as pending', async () => {
    const queue = createQueue({ concurrency: 1 });
    const gate = deferred();
    const first = queue.add(() => gate.promise);
    const second = queue.add(async () => {});
    const third = queue.add(async () => {});

    await new Promise((r) => setTimeout(r, 1));
    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(2);

    gate.resolve();
    await Promise.all([first, second, third]);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  it('counts a task as running until it finishes, including after it fails', async () => {
    const queue = createQueue({ concurrency: 1 });
    const gate = deferred();
    const failing = queue.add(async () => {
      await gate.promise;
      throw new Error('late failure');
    });

    await new Promise((r) => setTimeout(r, 1));
    expect(queue.running).toBe(1);

    gate.resolve();
    await expect(failing).rejects.toThrow('late failure');
    expect(queue.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves right away when nothing was added', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running and pending tasks finished', async () => {
    const queue = createQueue({ concurrency: 1 });
    const finished: string[] = [];
    queue.add(async () => {
      await new Promise((r) => setTimeout(r, 5));
      finished.push('a');
    });
    queue.add(async () => {
      await new Promise((r) => setTimeout(r, 5));
      finished.push('b');
    });

    await queue.onIdle();
    expect(finished).toEqual(['a', 'b']);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  it('resolves even when some tasks failed', async () => {
    const queue = createQueue({ concurrency: 2 });
    queue.add(async () => {
      throw new Error('ignored by onIdle');
    }).catch(() => {});
    queue.add(async () => 1);

    await expect(queue.onIdle()).resolves.toBeUndefined();
  });
});

describe('errors', () => {
  it('rejects with the error of a failing async task', async () => {
    const queue = createQueue({ concurrency: 1 });
    const boom = new Error('boom');
    await expect(queue.add(async () => Promise.reject(boom))).rejects.toBe(boom);
  });

  it('rejects with the error of a task that throws synchronously', async () => {
    const queue = createQueue({ concurrency: 1 });
    const boom = new Error('sync boom');
    await expect(
      queue.add(() => {
        throw boom;
      }),
    ).rejects.toBe(boom);
  });

  it('keeps running other tasks after one fails', async () => {
    const queue = createQueue({ concurrency: 1 });
    const failing = queue.add(async () => {
      throw new Error('fail');
    });
    const after = queue.add(async () => 'still running');

    await expect(failing).rejects.toThrow('fail');
    await expect(after).resolves.toBe('still running');
  });

  it('does not let a failure free more slots than allowed', async () => {
    const queue = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;
    const track = async (fail: boolean) => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 2));
      active--;
      if (fail) throw new Error('x');
    };
    const results = await Promise.allSettled([
      queue.add(() => track(true)),
      queue.add(() => track(false)),
      queue.add(() => track(true)),
      queue.add(() => track(false)),
    ]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'fulfilled', 'rejected', 'fulfilled']);
    expect(maxActive).toBe(2);
  });
});

describe('add', () => {
  it('resolves with the value returned by an async task', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(async () => 42)).resolves.toBe(42);
  });

  it('resolves with the value returned by a sync task', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.add(() => 'ok')).resolves.toBe('ok');
  });
});
