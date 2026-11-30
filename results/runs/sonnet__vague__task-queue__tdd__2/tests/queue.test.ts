import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity, undefined as any, '2' as any])('throws RangeError for %s', (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });
});

describe('results', () => {
  it('resolves with sync and async task results', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 1)).resolves.toBe(1);
    await expect(q.add(async () => 2)).resolves.toBe(2);
  });
  it('rejects with task error, including sync throws', async () => {
    const q = createQueue({ concurrency: 1 });
    const e = new Error('x');
    await expect(q.add(() => Promise.reject(e))).rejects.toBe(e);
    await expect(q.add(() => { throw e; })).rejects.toBe(e);
  });
});

describe('concurrency', () => {
  it('never exceeds concurrency and starts in order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    let active = 0;
    let max = 0;
    const gates = [0, 1, 2, 3, 4].map(() => deferred());
    const results = gates.map((g, i) =>
      q.add(async () => {
        started.push(i);
        active++;
        max = Math.max(max, active);
        await g.promise;
        active--;
        return i;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    gates[1].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    gates.forEach((g) => g.resolve());
    expect(await Promise.all(results)).toEqual([0, 1, 2, 3, 4]);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(max).toBe(2);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('a failing task does not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(() => Promise.reject(new Error('boom')));
    const b = q.add(() => { throw new Error('sync'); });
    const c = q.add(() => 'ok');
    await expect(a).rejects.toThrow('boom');
    await expect(b).rejects.toThrow('sync');
    await expect(c).resolves.toBe('ok');
    expect(q.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when empty', async () => {
    await expect(createQueue({ concurrency: 1 }).onIdle()).resolves.toBeUndefined();
  });
  it('waits for running and pending tasks, even failing ones', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = deferred();
    q.add(() => g.promise);
    q.add(() => Promise.reject(new Error('x'))).catch(() => {});
    let idle = false;
    const p = q.onIdle().then(() => { idle = true; });
    await tick();
    expect(idle).toBe(false);
    g.resolve();
    await p;
    expect(idle).toBe(true);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('multiple waiters all resolve', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = deferred();
    q.add(() => g.promise);
    const w = Promise.all([q.onIdle(), q.onIdle()]);
    g.resolve();
    await w;
  });
});
