import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

// A task whose completion the test controls.
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createQueue: concurrency limit', () => {
  it('never runs more than `concurrency` tasks at the same time', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;
    const results = [];
    for (let i = 0; i < 12; i++) {
      results.push(
        q.add(async () => {
          active++;
          maxActive = Math.max(maxActive, active);
          await tick();
          active--;
        }),
      );
    }
    await Promise.all(results);
    expect(maxActive).toBe(3);
  });

  it('runs up to `concurrency` tasks immediately when slots are free', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const gates = [deferred(), deferred(), deferred()];
    for (let i = 0; i < 3; i++) {
      void q.add(() => {
        started.push(i);
        return gates[i].promise;
      });
    }
    await tick();
    expect(started).toEqual([0, 1]);
    gates[0].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    gates[1].resolve();
    gates[2].resolve();
    await q.onIdle();
  });
});

describe('createQueue: ordering', () => {
  it('starts tasks in the order they were added (concurrency 1)', async () => {
    const q = createQueue({ concurrency: 1 });
    const order: number[] = [];
    const ps = [0, 1, 2, 3, 4].map((i) =>
      q.add(async () => {
        order.push(i);
        await tick();
      }),
    );
    await Promise.all(ps);
    expect(order).toEqual([0, 1, 2, 3, 4]);
  });

  it('starts waiting tasks in FIFO order when a slot frees up', async () => {
    const q = createQueue({ concurrency: 2 });
    const order: string[] = [];
    const gateA = deferred();
    const gateB = deferred();
    void q.add(() => {
      order.push('A');
      return gateA.promise;
    });
    void q.add(() => {
      order.push('B');
      return gateB.promise;
    });
    void q.add(() => order.push('C'));
    void q.add(() => order.push('D'));
    await tick();
    gateB.resolve(); // B finishes first, so C should start next
    await tick();
    expect(order).toEqual(['A', 'B', 'C', 'D']);
    gateA.resolve();
    await q.onIdle();
  });
});

describe('createQueue: results and errors', () => {
  it('resolves add() with the value the task returns', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'hello')).resolves.toBe('hello');
  });

  it('rejects add() with the error the task throws', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(async () => {
      throw err;
    })).rejects.toBe(err);
  });

  it('rejects add() when the task throws synchronously', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('sync boom');
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('a failing task does not prevent other tasks from completing', async () => {
    const q = createQueue({ concurrency: 2 });
    const results = await Promise.allSettled([
      q.add(async () => 1),
      q.add(async () => {
        throw new Error('fail');
      }),
      q.add(async () => 3),
      q.add(async () => 4),
    ]);
    expect(results.map((r) => r.status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
      'fulfilled',
    ]);
  });

  it('a synchronously throwing task does not block queued tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const bad = q.add(() => {
      throw new Error('sync');
    });
    const good = q.add(async () => 'ok');
    await expect(bad).rejects.toThrow('sync');
    await expect(good).resolves.toBe('ok');
  });

  it('a failing task frees its slot so later tasks still run', async () => {
    const q = createQueue({ concurrency: 1 });
    void q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    await expect(q.add(async () => 'next')).resolves.toBe('next');
  });
});

describe('createQueue: onIdle', () => {
  it('resolves immediately when the queue is empty', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all running tasks have finished', async () => {
    const q = createQueue({ concurrency: 2 });
    let finished = 0;
    const gate = deferred();
    void q.add(async () => {
      await gate.promise;
      finished++;
    });
    void q.add(async () => {
      await gate.promise;
      finished++;
    });
    let idle = false;
    const p = q.onIdle().then(() => {
      idle = true;
    });
    await tick();
    expect(idle).toBe(false);
    gate.resolve();
    await p;
    expect(finished).toBe(2);
  });

  it('waits for pending (not yet started) tasks too', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    let lastDone = false;
    void q.add(() => gate.promise);
    void q.add(async () => {
      lastDone = true;
    });
    const idle = q.onIdle();
    gate.resolve();
    await idle;
    expect(lastDone).toBe(true);
  });

  it('resolves even if some tasks failed', async () => {
    const q = createQueue({ concurrency: 2 });
    void q.add(async () => {
      throw new Error('a');
    }).catch(() => {});
    void q.add(async () => 1);
    await expect(q.onIdle()).resolves.toBeUndefined();
  });
});

describe('createQueue: running and pending metrics', () => {
  it('reports running and pending counts while tasks are queued', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = [deferred(), deferred(), deferred(), deferred()];
    for (const g of gates) void q.add(() => g.promise);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    gates[0].resolve();
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    gates.forEach((g) => g.resolve());
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('running is 0 by the time an awaited add() resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => 'done');
    expect(q.running).toBe(0);
  });

  it('pending is 0 after a failing task finishes', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('createQueue: invalid concurrency', () => {
  it.each([0, -1, -0.5, 1.5, NaN])(
    'throws RangeError for concurrency %p',
    (value) => {
      expect(() => createQueue({ concurrency: value })).toThrow(RangeError);
    },
  );

  it('throws RangeError when concurrency is missing', () => {
    expect(() => createQueue({} as { concurrency: number })).toThrow(RangeError);
  });

  it('throws RangeError when concurrency is a string', () => {
    expect(() => createQueue({ concurrency: '2' as unknown as number })).toThrow(RangeError);
  });

  it('accepts concurrency of 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});
