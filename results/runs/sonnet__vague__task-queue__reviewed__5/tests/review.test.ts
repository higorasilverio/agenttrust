import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity, '2' as any, undefined as any, null as any])(
    'throws RangeError for concurrency %s',
    (c) => {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    },
  );
  it('throws RangeError for missing options', () => {
    expect(() => (createQueue as any)()).toThrow(RangeError);
  });
  it('accepts concurrency 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('results and errors', () => {
  it('resolves with async task result', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(async () => 42)).toBe(42);
  });
  it('resolves with sync task result', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 'x')).toBe('x');
  });
  it('rejects with the async task error', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(async () => { throw err; })).rejects.toBe(err);
  });
  it('rejects with the sync-thrown error', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('sync');
    await expect(q.add(() => { throw err; })).rejects.toBe(err);
  });
  it('a failing task does not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => { throw new Error('a'); });
    const b = q.add(() => 'b');
    const c = q.add(() => { throw new Error('c'); });
    const d = q.add(async () => 'd');
    await expect(a).rejects.toThrow('a');
    expect(await b).toBe('b');
    await expect(c).rejects.toThrow('c');
    expect(await d).toBe('d');
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('concurrency and order', () => {
  it('never exceeds concurrency and runs everything', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0, max = 0, done = 0;
    const ps = Array.from({ length: 20 }, () =>
      q.add(async () => {
        active++; max = Math.max(max, active);
        await tick();
        active--; done++;
      }),
    );
    await Promise.all(ps);
    expect(max).toBe(3);
    expect(done).toBe(20);
  });
  it('starts tasks in the order added', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ps = Array.from({ length: 8 }, (_, i) =>
      q.add(async () => { started.push(i); await tick(); }),
    );
    await Promise.all(ps);
    expect(started).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });
  it('concurrency 1 runs strictly serially in order', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = [deferred(), deferred(), deferred()];
    const started: number[] = [];
    d.forEach((x, i) => q.add(() => { started.push(i); return x.promise; }));
    await tick();
    expect(started).toEqual([0]);
    d[0].resolve(); await tick();
    expect(started).toEqual([0, 1]);
    d[1].resolve(); await tick();
    expect(started).toEqual([0, 1, 2]);
    d[2].resolve();
    await q.onIdle();
  });
  it('sync tasks do not exceed the limit', async () => {
    const q = createQueue({ concurrency: 2 });
    let active = 0, max = 0;
    await Promise.all(Array.from({ length: 10 }, () =>
      q.add(() => { active++; max = Math.max(max, active); active--; })));
    expect(max).toBeLessThanOrEqual(2);
  });
  it('a task can add to the queue it runs in (concurrency 2)', async () => {
    const q = createQueue({ concurrency: 2 });
    const r = await q.add(async () => q.add(async () => 'inner'));
    expect(r).toBe('inner');
  });
});

describe('running / pending', () => {
  it('reflect state while tasks are blocked', async () => {
    const q = createQueue({ concurrency: 2 });
    const ds = [deferred(), deferred(), deferred(), deferred()];
    ds.forEach((d) => q.add(() => d.promise));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    ds[0].resolve(); await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    ds[1].resolve(); ds[2].resolve(); ds[3].resolve();
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('are already updated when the add() promise resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => 1);
    expect(q.running).toBe(0);
  });
  it('are already updated when the add() promise rejects', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => { throw new Error('x'); }).catch(() => {});
    expect(q.running).toBe(0);
  });
  it('next pending task is already running when previous add() resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    const first = q.add(async () => 1);
    q.add(() => d.promise);
    await first;
    expect(q.running).toBe(1);
    expect(q.pending).toBe(0);
    d.resolve();
  });
});

describe('onIdle', () => {
  it('resolves immediately on an empty queue', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
  });
  it('waits for running and pending tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    const d1 = deferred(), d2 = deferred();
    let finished = 0;
    q.add(() => d1.promise).then(() => finished++);
    q.add(() => d2.promise).then(() => finished++);
    let idle = false;
    const p = q.onIdle().then(() => { idle = true; });
    d1.resolve(); await tick();
    expect(idle).toBe(false);
    d2.resolve(); await p;
    expect(idle).toBe(true);
    expect(finished).toBe(2);
  });
  it('resolves even when tasks fail', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(async () => { throw new Error('x'); }).catch(() => {});
    await q.onIdle();
    expect(q.running).toBe(0);
  });
  it('supports multiple waiters', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    q.add(() => d.promise);
    const a = q.onIdle(), b = q.onIdle();
    d.resolve();
    await Promise.all([a, b]);
  });
  it('works again after becoming idle once', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(() => 1); await q.onIdle();
    const d = deferred();
    q.add(() => d.promise);
    let idle = false;
    const p = q.onIdle().then(() => { idle = true; });
    await tick();
    expect(idle).toBe(false);
    d.resolve(); await p;
  });
});
