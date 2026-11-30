import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue', () => {
  it('throws RangeError for invalid concurrency', () => {
    for (const bad of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => createQueue({ concurrency: bad })).toThrow(RangeError);
    }
  });

  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });

  it('resolves with the task value, sync or async', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'x')).resolves.toBe('x');
  });

  it('rejects with the same error object the task threw', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(
      q.add(async () => {
        throw err;
      }),
    ).rejects.toBe(err);
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('never throws from add() for a sync throwing task', async () => {
    const q = createQueue({ concurrency: 1 });
    let promise: Promise<unknown> | undefined;
    expect(() => {
      promise = q.add(() => {
        throw new Error('sync');
      });
    }).not.toThrow();
    await expect(promise).rejects.toThrow('sync');
  });

  it('never runs more than `concurrency` tasks at once', async () => {
    const q = createQueue({ concurrency: 2 });
    let active = 0;
    let maxActive = 0;
    const gates = Array.from({ length: 5 }, () => deferred());
    const results = gates.map((g, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await g.promise;
        active--;
        return i;
      }),
    );
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    for (const g of gates) {
      g.resolve();
      await tick();
    }
    await expect(Promise.all(results)).resolves.toEqual([0, 1, 2, 3, 4]);
    expect(maxActive).toBe(2);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const started: number[] = [];
    const ps = [1, 2, 3].map((n) =>
      q.add(async () => {
        started.push(n);
        await tick();
      }),
    );
    await Promise.all(ps);
    expect(started).toEqual([1, 2, 3]);
  });

  it('starts a waiting task as soon as a slot frees, not when all running finish', async () => {
    const q = createQueue({ concurrency: 2 });
    const slow = deferred();
    const fast = deferred();
    const third = deferred();
    let thirdStarted = false;

    q.add(() => slow.promise);
    q.add(() => fast.promise);
    q.add(() => {
      thirdStarted = true;
      return third.promise;
    });

    expect(thirdStarted).toBe(false);
    fast.resolve();
    await tick();
    expect(thirdStarted).toBe(true);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(0);
    slow.resolve();
    third.resolve();
    await q.onIdle();
  });

  it('a failed task frees its slot and the queue keeps working', async () => {
    const q = createQueue({ concurrency: 1 });
    const failing = q.add(async () => {
      throw new Error('fail');
    });
    const after = q.add(() => 'ok');
    await expect(failing).rejects.toThrow('fail');
    await expect(after).resolves.toBe('ok');
  });

  it('running and pending reflect the current state', async () => {
    const q = createQueue({ concurrency: 1 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
    const g = deferred();
    const p1 = q.add(() => g.promise);
    const p2 = q.add(() => 1);
    expect(q.running).toBe(1);
    expect(q.pending).toBe(1);
    g.resolve();
    await Promise.all([p1, p2]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('onIdle resolves immediately when already idle', async () => {
    const q = createQueue({ concurrency: 3 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('onIdle waits for running and pending tasks', async () => {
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

  it('onIdle resolves even when tasks failed and never rejects', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    q.add(() => {
      throw new Error('y');
    }).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('onIdle waits for tasks added by a running task', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: string[] = [];
    q.add(async () => {
      order.push('parent');
      q.add(async () => {
        await tick();
        order.push('child');
      });
    });
    await q.onIdle();
    expect(order).toEqual(['parent', 'child']);
  });

  it('every caller of onIdle gets a promise that resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = deferred();
    q.add(() => g.promise);
    const waiters = [q.onIdle(), q.onIdle(), q.onIdle()];
    g.resolve();
    await expect(Promise.all(waiters)).resolves.toHaveLength(3);
  });

  it('each queue has its own state', async () => {
    const a = createQueue({ concurrency: 1 });
    const b = createQueue({ concurrency: 1 });
    const g = deferred();
    a.add(() => g.promise);
    a.add(() => 1);
    expect(a.running).toBe(1);
    expect(a.pending).toBe(1);
    expect(b.running).toBe(0);
    expect(b.pending).toBe(0);
    await expect(b.add(() => 'b')).resolves.toBe('b');
    g.resolve();
    await a.onIdle();
  });
});
