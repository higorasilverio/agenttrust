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

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity, '2' as unknown as number, undefined as unknown as number])(
    'throws RangeError for concurrency %p',
    (concurrency) => {
      expect(() => createQueue({ concurrency })).toThrow(RangeError);
    },
  );

  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('concurrency limit', () => {
  it('never runs more than `concurrency` tasks at once', async () => {
    const q = createQueue({ concurrency: 2 });
    let current = 0;
    let max = 0;
    const gates = Array.from({ length: 5 }, () => deferred());

    const promises = gates.map((gate, i) =>
      q.add(async () => {
        current++;
        max = Math.max(max, current);
        await gate.promise;
        current--;
        return i;
      }),
    );

    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);

    for (const gate of gates) {
      gate.resolve();
      await tick();
    }
    await expect(Promise.all(promises)).resolves.toEqual([0, 1, 2, 3, 4]);
    expect(max).toBe(2);
  });

  it('starts tasks in insertion order', async () => {
    const q = createQueue({ concurrency: 1 });
    const started: number[] = [];
    const promises = [0, 1, 2, 3].map((i) =>
      q.add(async () => {
        started.push(i);
        await tick();
      }),
    );
    await Promise.all(promises);
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('starts a waiting task as soon as any slot is free', async () => {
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

    await tick();
    expect(thirdStarted).toBe(false);

    fast.resolve();
    await tick();
    expect(thirdStarted).toBe(true);
    expect(q.running).toBe(2);

    slow.resolve();
    third.resolve();
    await q.onIdle();
  });
});

describe('add()', () => {
  it('resolves with the value of a sync task', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(() => 42)).resolves.toBe(42);
  });

  it('resolves with the value of an async task', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(async () => 'hi')).resolves.toBe('hi');
  });

  it('rejects with the same error object when the task rejects', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
  });

  it('turns a synchronous throw into a rejection without throwing from add', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('sync boom');
    let promise: Promise<unknown> | undefined;
    expect(() => {
      promise = q.add(() => {
        throw err;
      });
    }).not.toThrow();
    await expect(promise).rejects.toBe(err);
  });

  it('keeps working after a failed task', async () => {
    const q = createQueue({ concurrency: 1 });
    const failed = q.add(() => {
      throw new Error('x');
    });
    const ok = q.add(() => 'after');
    await expect(failed).rejects.toThrow('x');
    await expect(ok).resolves.toBe('after');
  });

  it('a failed task frees its slot for waiting tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    const first = q.add(async () => {
      await gate.promise;
      throw new Error('fail');
    });
    const second = q.add(() => 'second');
    expect(q.pending).toBe(1);
    gate.resolve();
    await expect(first).rejects.toThrow('fail');
    await expect(second).resolves.toBe('second');
  });
});

describe('running and pending', () => {
  it('reports zero when empty', () => {
    const q = createQueue({ concurrency: 3 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('counts running and waiting tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    q.add(() => gate.promise);
    q.add(() => 1);
    q.add(() => 2);
    expect(q.running).toBe(1);
    expect(q.pending).toBe(2);
    gate.resolve();
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('onIdle()', () => {
  it('resolves immediately when already idle', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves after all running and waiting tasks finish', async () => {
    const q = createQueue({ concurrency: 1 });
    const done: number[] = [];
    q.add(async () => {
      await tick();
      done.push(1);
    });
    q.add(async () => {
      await tick();
      done.push(2);
    });
    await q.onIdle();
    expect(done).toEqual([1, 2]);
  });

  it('resolves even when tasks failed, and never rejects', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(() => {
      throw new Error('a');
    }).catch(() => {});
    q.add(() => Promise.reject(new Error('b'))).catch(() => {});
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('waits for tasks added by a running task', async () => {
    const q = createQueue({ concurrency: 1 });
    const results: string[] = [];
    q.add(async () => {
      await tick();
      results.push('parent');
      q.add(async () => {
        await tick();
        results.push('child');
      });
    });
    await q.onIdle();
    expect(results).toEqual(['parent', 'child']);
  });

  it('every caller gets a promise that resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    q.add(() => gate.promise);
    const a = q.onIdle();
    const b = q.onIdle();
    gate.resolve();
    await expect(Promise.all([a, b])).resolves.toEqual([undefined, undefined]);
  });
});

describe('isolation', () => {
  it('each queue has its own state', async () => {
    const q1 = createQueue({ concurrency: 1 });
    const q2 = createQueue({ concurrency: 1 });
    const gate = deferred();
    q1.add(() => gate.promise);
    q1.add(() => 1);
    expect(q1.running).toBe(1);
    expect(q1.pending).toBe(1);
    expect(q2.running).toBe(0);
    expect(q2.pending).toBe(0);
    await expect(q2.add(() => 'q2')).resolves.toBe('q2');
    gate.resolve();
    await q1.onIdle();
  });
});
