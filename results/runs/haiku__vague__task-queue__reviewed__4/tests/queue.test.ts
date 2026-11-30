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
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for concurrency %s', (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });

  it('accepts a positive integer', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
    expect(() => createQueue({ concurrency: 10 })).not.toThrow();
  });
});

describe('createQueue add', () => {
  it('resolves with the task result', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'ok')).resolves.toBe('ok');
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
    let current = 0;
    let peak = 0;
    const jobs = Array.from({ length: 10 }, (_, i) =>
      q.add(async () => {
        current++;
        peak = Math.max(peak, current);
        await tick();
        await tick();
        current--;
        return i;
      }),
    );
    const results = await Promise.all(jobs);
    expect(peak).toBe(3);
    expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    await Promise.all(
      [1, 2, 3, 4].map((n) =>
        q.add(async () => {
          order.push(n);
          await tick();
        }),
      ),
    );
    expect(order).toEqual([1, 2, 3, 4]);
  });

  it('a failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(() => 'a');
    const bad = q.add(() => {
      throw new Error('fail');
    });
    const c = q.add(() => 'c');
    await expect(a).resolves.toBe('a');
    await expect(bad).rejects.toThrow('fail');
    await expect(c).resolves.toBe('c');
  });

  it('frees the slot after a rejected task so the next one runs', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred<void>();
    const first = q.add(async () => {
      await gate.promise;
      throw new Error('x');
    });
    const second = q.add(() => 'second');
    expect(q.running).toBe(1);
    expect(q.pending).toBe(1);
    gate.resolve();
    await expect(first).rejects.toThrow('x');
    await expect(second).resolves.toBe('second');
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [deferred<void>(), deferred<void>(), deferred<void>(), deferred<void>()];
    const promises = gates.map((g, i) =>
      q.add(async () => {
        await g.promise;
        return i;
      }),
    );

    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);

    gates[0].resolve();
    await tick();
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);

    gates.forEach((g) => g.resolve());
    await Promise.all(promises);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when nothing is queued', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all tasks finish, including waiting ones', async () => {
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
    const p1 = q.add(() => {
      throw new Error('nope');
    });
    const p2 = q.add(() => 1);
    await q.onIdle();
    await expect(p1).rejects.toThrow('nope');
    await expect(p2).resolves.toBe(1);
  });
});
