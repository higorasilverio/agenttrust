import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue validation', () => {
  it.each([0, -1, 1.5, NaN, Number.NaN, '2' as unknown as number, undefined as unknown as number])(
    'throws RangeError for invalid concurrency %p',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );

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
    let active = 0;
    let maxActive = 0;
    const gates = Array.from({ length: 10 }, () => deferred());

    const promises = gates.map((gate) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await gate.promise;
        active--;
      }),
    );

    await tick();
    expect(q.running).toBe(3);
    expect(q.pending).toBe(7);
    expect(maxActive).toBe(3);

    for (const gate of gates) {
      gate.resolve();
      await tick();
    }
    await Promise.all(promises);
    expect(maxActive).toBe(3);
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

  it('starts a task synchronously when a slot is free', () => {
    const q = createQueue({ concurrency: 1 });
    let started = false;
    void q.add(() => {
      started = true;
      return new Promise<void>(() => {});
    });
    expect(started).toBe(true);
    expect(q.running).toBe(1);
  });

  it('a failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 2 });
    const results = await Promise.allSettled([
      q.add(() => 'a'),
      q.add(() => {
        throw new Error('fail');
      }),
      q.add(async () => {
        await tick();
        return 'c';
      }),
      q.add(() => 'd'),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
      'fulfilled',
    ]);
    expect(results[2]).toEqual({ status: 'fulfilled', value: 'c' });
    expect(results[3]).toEqual({ status: 'fulfilled', value: 'd' });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);

    const p1 = q.add(() => gate.promise);
    const p2 = q.add(() => 'x');
    expect(q.running).toBe(1);
    expect(q.pending).toBe(1);

    gate.resolve();
    await Promise.all([p1, p2]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when nothing is queued', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running and pending tasks finish', async () => {
    const q = createQueue({ concurrency: 1 });
    const done: string[] = [];
    void q.add(async () => {
      await tick();
      done.push('a');
    });
    void q.add(async () => {
      await tick();
      done.push('b');
    });
    void q.add(() => {
      throw new Error('ignored');
    }).catch(() => {});

    await q.onIdle();
    expect(done).toEqual(['a', 'b']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});
