import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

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
  it.each([0, -1, 1.5, NaN, Infinity, '2' as unknown as number, undefined as unknown as number])(
    'throws RangeError for concurrency %s',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );

  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('createQueue results', () => {
  it('resolves with the task result', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'hi')).resolves.toBe('hi');
  });

  it('rejects with the task error, including synchronous throws', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(async () => { throw err; })).rejects.toBe(err);
    await expect(q.add((() => { throw err; }) as () => number)).rejects.toBe(err);
  });

  it('one failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const failing = q.add(async () => { throw new Error('x'); });
    const ok = q.add(async () => 'ok');
    await expect(failing).rejects.toThrow('x');
    await expect(ok).resolves.toBe('ok');
    await expect(q.add(() => 1)).resolves.toBe(1);
  });
});

describe('concurrency limit and ordering', () => {
  it('never runs more than `concurrency` tasks at once', async () => {
    const limit = 3;
    const q = createQueue({ concurrency: limit });
    let active = 0;
    let maxActive = 0;
    const tasks = Array.from({ length: 20 }, () =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await delay(5);
        active--;
      }),
    );
    await Promise.all(tasks);
    expect(maxActive).toBe(limit);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const started: number[] = [];
    const tasks = [0, 1, 2, 3].map((i) =>
      q.add(async () => {
        started.push(i);
        await delay(2);
      }),
    );
    await Promise.all(tasks);
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('starts a waiting task as soon as a slot frees up', async () => {
    const q = createQueue({ concurrency: 1 });
    const gate = deferred();
    let secondStarted = false;
    q.add(() => gate.promise);
    q.add(() => { secondStarted = true; });
    await delay(0);
    expect(secondStarted).toBe(false);
    gate.resolve();
    await q.onIdle();
    expect(secondStarted).toBe(true);
  });
});

describe('running and pending', () => {
  it('reports running and pending counts', async () => {
    const q = createQueue({ concurrency: 2 });
    const g1 = deferred();
    const g2 = deferred();
    const g3 = deferred();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);

    const p1 = q.add(() => g1.promise);
    const p2 = q.add(() => g2.promise);
    const p3 = q.add(() => g3.promise);

    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);

    g1.resolve();
    await p1;
    await delay(0);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(0);

    g2.resolve();
    g3.resolve();
    await Promise.all([p2, p3]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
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
    q.add(async () => { await delay(5); done.push('a'); });
    q.add(async () => { throw new Error('ignored'); }).catch(() => {});
    q.add(async () => { await delay(5); done.push('c'); });
    await q.onIdle();
    expect(done).toEqual(['a', 'c']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});
