import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity, '2' as unknown as number])(
    'throws RangeError for concurrency %p',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );

  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('concurrency limit', () => {
  it('never runs more than `concurrency` tasks at once', async () => {
    const q = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;
    const jobs = Array.from({ length: 6 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await tick();
        await tick();
        active--;
        return i;
      }),
    );
    await expect(Promise.all(jobs)).resolves.toEqual([0, 1, 2, 3, 4, 5]);
    expect(maxActive).toBe(2);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const started: number[] = [];
    await Promise.all(
      [1, 2, 3].map((n) =>
        q.add(() => {
          started.push(n);
        }),
      ),
    );
    expect(started).toEqual([1, 2, 3]);
  });

  it('starts a waiting task as soon as any slot frees, not in batches', async () => {
    const q = createQueue({ concurrency: 2 });
    const d1 = deferred();
    const d2 = deferred();
    const d3 = deferred();
    let thirdStarted = false;

    q.add(() => d1.promise);
    q.add(() => d2.promise);
    q.add(() => {
      thirdStarted = true;
      return d3.promise;
    });

    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    expect(thirdStarted).toBe(false);

    d1.resolve();
    await tick();
    expect(thirdStarted).toBe(true);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(0);

    d2.resolve();
    d3.resolve();
  });
});

describe('add results', () => {
  it('resolves with a sync return value', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(() => 42)).resolves.toBe(42);
  });

  it('resolves with a promise value', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(async () => 'ok')).resolves.toBe('ok');
  });

  it('rejects with the same error object when the task rejects', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
  });

  it('rejects (does not throw) when the task throws synchronously', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('sync');
    let thrown: unknown = null;
    let promise: Promise<unknown> | undefined;
    try {
      promise = q.add(() => {
        throw err;
      });
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeNull();
    await expect(promise).rejects.toBe(err);
  });
});

describe('failures do not block the queue', () => {
  it('frees the slot after a failed task', async () => {
    const q = createQueue({ concurrency: 1 });
    const failing = q.add(() => {
      throw new Error('fail');
    });
    const next = q.add(() => 'after');
    await expect(failing).rejects.toThrow('fail');
    await expect(next).resolves.toBe('after');
  });

  it('keeps working after several failures', async () => {
    const q = createQueue({ concurrency: 2 });
    const results = await Promise.allSettled([
      q.add(() => Promise.reject(new Error('a'))),
      q.add(() => {
        throw new Error('b');
      }),
      q.add(() => 'c'),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      'rejected',
      'rejected',
      'fulfilled',
    ]);
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);

    const a = q.add(() => d.promise);
    const b = q.add(() => 'b');
    expect(q.running).toBe(1);
    expect(q.pending).toBe(1);

    d.resolve();
    await Promise.all([a, b]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('decrements running after a task rejects', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(() => Promise.reject(new Error('x')))).rejects.toThrow();
    expect(q.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when already idle', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves after all running and waiting tasks finish', async () => {
    const q = createQueue({ concurrency: 1 });
    const done: string[] = [];
    q.add(async () => {
      await tick();
      done.push('a');
    });
    q.add(async () => {
      await tick();
      done.push('b');
    });
    await q.onIdle();
    expect(done).toEqual(['a', 'b']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('resolves and does not reject when tasks failed', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(() => Promise.reject(new Error('bad'))).catch(() => {});
    q.add(() => {
      throw new Error('worse');
    }).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('waits for tasks added by a running task', async () => {
    const q = createQueue({ concurrency: 1 });
    const done: string[] = [];
    q.add(async () => {
      await tick();
      q.add(async () => {
        await tick();
        done.push('child');
      });
      done.push('parent');
    });
    await q.onIdle();
    expect(done).toEqual(['parent', 'child']);
  });

  it('every caller gets a promise that resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    q.add(() => d.promise);
    const waiters = [q.onIdle(), q.onIdle(), q.onIdle()];
    d.resolve();
    await expect(Promise.all(waiters)).resolves.toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe('isolation', () => {
  it('each queue has its own state', async () => {
    const q1 = createQueue({ concurrency: 1 });
    const q2 = createQueue({ concurrency: 1 });
    const d = deferred();
    q1.add(() => d.promise);
    q1.add(() => 'x');
    expect(q1.running).toBe(1);
    expect(q1.pending).toBe(1);
    expect(q2.running).toBe(0);
    expect(q2.pending).toBe(0);
    await expect(q2.add(() => 'y')).resolves.toBe('y');
    d.resolve();
    await q1.onIdle();
  });
});
