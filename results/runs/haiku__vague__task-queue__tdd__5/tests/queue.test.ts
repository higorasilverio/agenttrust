import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for concurrency %s', (concurrency) => {
    expect(() => createQueue({ concurrency })).toThrow(RangeError);
  });
});

describe('add', () => {
  it('resolves with the result of a sync task', async () => {
    const queue = createQueue({ concurrency: 1 });
    await expect(queue.add(() => 42)).resolves.toBe(42);
  });

  it('resolves with the result of an async task', async () => {
    const queue = createQueue({ concurrency: 1 });
    await expect(queue.add(async () => 'done')).resolves.toBe('done');
  });

  it('rejects with the error of a failing task', async () => {
    const queue = createQueue({ concurrency: 1 });
    const boom = new Error('boom');
    await expect(queue.add(() => Promise.reject(boom))).rejects.toBe(boom);
  });

  it('does not let a failing task block or break the others', async () => {
    const queue = createQueue({ concurrency: 1 });
    const failing = queue.add(async () => {
      throw new Error('fail');
    });
    const after = queue.add(async () => 'ok');
    await expect(failing).rejects.toThrow('fail');
    await expect(after).resolves.toBe('ok');
  });
});

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('concurrency limit and order', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const queue = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;
    const task = async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await tick();
      await tick();
      active--;
    };
    await Promise.all(Array.from({ length: 6 }, () => queue.add(task)));
    expect(maxActive).toBe(2);
  });

  it('starts waiting tasks in the order they were added', async () => {
    const queue = createQueue({ concurrency: 1 });
    const started: number[] = [];
    const jobs = [1, 2, 3].map((n) =>
      queue.add(async () => {
        started.push(n);
        await tick();
      }),
    );
    await Promise.all(jobs);
    expect(started).toEqual([1, 2, 3]);
  });

  it('starts a waiting task only once a slot frees up', async () => {
    const queue = createQueue({ concurrency: 1 });
    const gate = deferred();
    let secondStarted = false;
    queue.add(() => gate.promise);
    const second = queue.add(() => {
      secondStarted = true;
    });
    await tick();
    expect(secondStarted).toBe(false);
    gate.resolve();
    await second;
    expect(secondStarted).toBe(true);
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const queue = createQueue({ concurrency: 1 });
    const gate = deferred();
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);

    const first = queue.add(() => gate.promise);
    const second = queue.add(async () => {});
    await tick();
    expect(queue.running).toBe(1);
    expect(queue.pending).toBe(1);

    gate.resolve();
    await Promise.all([first, second]);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when the queue is empty', async () => {
    const queue = createQueue({ concurrency: 2 });
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running and pending tasks finish', async () => {
    const queue = createQueue({ concurrency: 1 });
    const done: string[] = [];
    queue.add(async () => {
      await tick();
      done.push('a');
    });
    queue.add(async () => {
      await tick();
      done.push('b');
    });
    await queue.onIdle();
    expect(done).toEqual(['a', 'b']);
    expect(queue.running).toBe(0);
    expect(queue.pending).toBe(0);
  });

  it('still resolves when some tasks fail', async () => {
    const queue = createQueue({ concurrency: 2 });
    queue.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    queue.add(async () => 'ok');
    await expect(queue.onIdle()).resolves.toBeUndefined();
  });
});
