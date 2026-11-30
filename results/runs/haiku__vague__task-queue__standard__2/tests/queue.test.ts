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
  it.each([0, -1, 1.5, NaN, Infinity, '2' as unknown as number])(
    'throws RangeError for concurrency %s',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );

  it('accepts concurrency 1', () => {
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
    await expect(q.add(async () => { throw err; })).rejects.toBe(err);
    await expect(q.add(() => { throw err; })).rejects.toBe(err);
  });

  it('a failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const results = await Promise.allSettled([
      q.add(() => 1),
      q.add(() => { throw new Error('x'); }),
      q.add(async () => 3),
    ]);
    expect(results[0]).toEqual({ status: 'fulfilled', value: 1 });
    expect(results[1].status).toBe('rejected');
    expect(results[2]).toEqual({ status: 'fulfilled', value: 3 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('never runs more than concurrency tasks at the same time', async () => {
    const limit = 3;
    const q = createQueue({ concurrency: limit });
    let current = 0;
    let max = 0;
    const jobs = Array.from({ length: 20 }, (_, i) =>
      q.add(async () => {
        current++;
        max = Math.max(max, current);
        await tick();
        await tick();
        current--;
        return i;
      }),
    );
    const values = await Promise.all(jobs);
    expect(max).toBe(limit);
    expect(values).toEqual(Array.from({ length: 20 }, (_, i) => i));
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const gates = Array.from({ length: 5 }, () => deferred());
    const jobs = gates.map((g, i) =>
      q.add(async () => {
        started.push(i);
        await g.promise;
        return i;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1]);
    gates[0].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    gates[1].resolve();
    gates[2].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2, 3, 4]);
    gates.forEach((g) => g.resolve());
    await Promise.all(jobs);
  });

  it('runs a task synchronously-throwing without breaking the queue', async () => {
    const q = createQueue({ concurrency: 1 });
    const bad = q.add((() => { throw new Error('sync'); }) as () => number);
    const good = q.add(() => 'ok');
    await expect(bad).rejects.toThrow('sync');
    await expect(good).resolves.toBe('ok');
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 2 });
    const gates = Array.from({ length: 4 }, () => deferred());
    const jobs = gates.map((g) => q.add(() => g.promise));
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    gates[0].resolve();
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    gates.forEach((g) => g.resolve());
    await Promise.all(jobs);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when nothing is queued', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('resolves only after all tasks, including waiting ones, finish', async () => {
    const q = createQueue({ concurrency: 1 });
    const done: string[] = [];
    q.add(async () => { await tick(); done.push('a'); });
    q.add(async () => { await tick(); done.push('b'); });
    q.add(async () => { await tick(); done.push('c'); });
    await q.onIdle();
    expect(done).toEqual(['a', 'b', 'c']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('resolves even when some tasks failed', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(() => { throw new Error('x'); }).catch(() => {});
    q.add(() => 1);
    await expect(q.onIdle()).resolves.toBeUndefined();
  });

  it('supports multiple waiters', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(() => tick());
    const a = q.onIdle();
    const b = q.onIdle();
    await Promise.all([a, b]);
    expect(q.running).toBe(0);
  });
});
