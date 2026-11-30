import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('invalid concurrency', () => {
  for (const bad of [0, -1, 1.5, NaN, '2' as any, undefined as any, null as any]) {
    it(`throws RangeError for ${String(bad)}`, () => {
      expect(() => createQueue({ concurrency: bad })).toThrow(RangeError);
    });
  }
  it('throws RangeError for missing options', () => {
    expect(() => createQueue(undefined as any)).toThrow(RangeError);
  });
  it('accepts 1', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});

describe('results', () => {
  it('resolves with async task result', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(async () => 42)).toBe(42);
  });
  it('resolves with sync task result', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 'x')).toBe('x');
  });
  it('rejects with the task error', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('boom');
    await expect(q.add(async () => { throw err; })).rejects.toBe(err);
  });
  it('rejects when task throws synchronously', async () => {
    const q = createQueue({ concurrency: 2 });
    const err = new Error('sync');
    await expect(q.add(() => { throw err; })).rejects.toBe(err);
  });
});

describe('concurrency limit and order', () => {
  it('never exceeds concurrency and runs all', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0, max = 0, done = 0;
    const ps = Array.from({ length: 20 }, () =>
      q.add(async () => {
        active++; max = Math.max(max, active);
        await tick();
        active--; done++;
      }));
    await Promise.all(ps);
    expect(max).toBe(3);
    expect(done).toBe(20);
  });
  it('starts tasks in the order added', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ps = Array.from({ length: 6 }, (_, i) =>
      q.add(async () => { started.push(i); await tick(); }));
    await Promise.all(ps);
    expect(started).toEqual([0, 1, 2, 3, 4, 5]);
  });
  it('concurrency 1 runs strictly one at a time in order', async () => {
    const q = createQueue({ concurrency: 1 });
    const log: string[] = [];
    const ps = [0, 1, 2].map((i) =>
      q.add(async () => { log.push(`s${i}`); await tick(); log.push(`e${i}`); }));
    await Promise.all(ps);
    expect(log).toEqual(['s0', 'e0', 's1', 'e1', 's2', 'e2']);
  });
  it('does not start a task beyond the limit', () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    let second = false;
    q.add(() => d.promise);
    q.add(() => { second = true; });
    expect(second).toBe(false);
    d.resolve();
  });
});

describe('failures isolated', () => {
  it('failing task does not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => { throw new Error('a'); });
    const b = q.add(async () => 'b');
    const c = q.add(() => { throw new Error('c'); });
    const d = q.add(async () => 'd');
    const r = await Promise.allSettled([a, b, c, d]);
    expect(r.map((x) => x.status)).toEqual(['rejected', 'fulfilled', 'rejected', 'fulfilled']);
    expect(await q.add(() => 'after')).toBe('after');
  });
  it('slot is released after failure', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => { throw new Error('x'); }).catch(() => {});
    await tick();
    expect(q.running).toBe(0);
  });
});

describe('running / pending', () => {
  it('reports counts while busy', async () => {
    const q = createQueue({ concurrency: 2 });
    const ds = [deferred(), deferred(), deferred(), deferred()];
    const ps = ds.map((d) => q.add(() => d.promise));
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    ds[0].resolve();
    await ps[0];
    await tick();
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    ds[1].resolve(); ds[2].resolve(); ds[3].resolve();
    await Promise.all(ps);
    await tick();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('is 0/0 on a fresh queue', () => {
    const q = createQueue({ concurrency: 1 });
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('running is already updated when the add() promise resolves', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => 1);
    expect(q.running).toBe(0);
  });
  it('running is already updated when the add() promise rejects', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => { throw new Error('x'); }).catch(() => {});
    expect(q.running).toBe(0);
  });
  it('a task added right after awaiting another starts at once when a slot is free', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => 1);
    const d = deferred();
    const p = q.add(() => d.promise);
    expect(q.running).toBe(1);
    expect(q.pending).toBe(0);
    d.resolve();
    await p;
  });
});

describe('onIdle', () => {
  it('resolves immediately when empty', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
  });
  it('waits for running and pending tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    let done = 0;
    for (let i = 0; i < 4; i++) q.add(async () => { await tick(); done++; });
    await q.onIdle();
    expect(done).toBe(4);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('resolves even if tasks fail', async () => {
    const q = createQueue({ concurrency: 2 });
    q.add(async () => { throw new Error('x'); }).catch(() => {});
    q.add(() => { throw new Error('y'); }).catch(() => {});
    await q.onIdle();
  });
  it('supports multiple waiters', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(async () => { await tick(); });
    await Promise.all([q.onIdle(), q.onIdle()]);
  });
  it('can be reused after idle', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(async () => 1);
    await q.onIdle();
    let ran = false;
    q.add(async () => { await tick(); ran = true; });
    await q.onIdle();
    expect(ran).toBe(true);
  });
  it('waits for tasks added by running tasks', async () => {
    const q = createQueue({ concurrency: 1 });
    let inner = false;
    q.add(async () => { q.add(async () => { await tick(); inner = true; }); });
    await q.onIdle();
    expect(inner).toBe(true);
  });
});
