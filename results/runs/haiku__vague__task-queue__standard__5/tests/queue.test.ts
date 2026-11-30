import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T = void>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, NaN, Number.NaN, '2' as unknown as number, undefined as unknown as number])(
    'throws RangeError for invalid concurrency %p',
    (value) => {
      expect(() => createQueue({ concurrency: value })).toThrow(RangeError);
    },
  );

  it('accepts concurrency of 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('add', () => {
  it('resolves with the task result', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'hi')).resolves.toBe('hi');
  });

  it('rejects with the task error', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('never runs more than concurrency tasks at once', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;
    const jobs = Array.from({ length: 10 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await tick();
        await tick();
        active--;
        return i;
      }),
    );
    const results = await Promise.all(jobs);
    expect(maxActive).toBe(3);
    expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    await Promise.all(
      [1, 2, 3, 4].map((n) =>
        q.add(async () => {
          await tick();
          order.push(n);
        }),
      ),
    );
    expect(order).toEqual([1, 2, 3, 4]);
  });

  it('one failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const failing = q.add(() => Promise.reject(new Error('x')));
    const ok = q.add(() => 'fine');
    await expect(failing).rejects.toThrow('x');
    await expect(ok).resolves.toBe('fine');
  });

  it('a synchronously throwing task does not break the queue', async () => {
    const q = createQueue({ concurrency: 1 });
    const bad = q.add((): number => {
      throw new Error('sync');
    });
    const good = q.add(() => 7);
    await expect(bad).rejects.toThrow('sync');
    await expect(good).resolves.toBe(7);
  });

  it('a task can add more tasks to the same queue (with a spare slot)', async () => {
    // The outer task holds a slot while it waits, so a second slot is needed.
    const q = createQueue({ concurrency: 2 });
    const result = await q.add(async () => {
      const inner = await q.add(() => 'inner');
      return `outer+${inner}`;
    });
    expect(result).toBe('outer+inner');
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [deferred<void>(), deferred<void>(), deferred<void>(), deferred<void>()];
    const promises = gates.map((g) => q.add(() => g.promise));

    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);

    gates[0].resolve();
    await promises[0];
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);

    gates[1].resolve();
    gates[2].resolve();
    gates[3].resolve();
    await Promise.all(promises);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('counts a task as running until it finishes, even after it settles with an error', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = deferred<void>();
    const p = q.add(async () => {
      await g.promise;
      throw new Error('e');
    });
    expect(q.running).toBe(1);
    g.resolve();
    await expect(p).rejects.toThrow('e');
    await tick();
    expect(q.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when the queue is empty', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running and pending tasks finish', async () => {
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

  it('resolves even when some tasks failed', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(() => Promise.reject(new Error('nope'))).catch(() => {});
    q.add(() => 1);
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});
