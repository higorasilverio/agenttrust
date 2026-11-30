import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

describe('results', () => {
  it('resolves with async and sync task results', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(async () => 1)).toBe(1);
    expect(await q.add(() => 2)).toBe(2);
  });
  it('rejects with the task error, including sync throws, without breaking others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => { throw new Error('a'); });
    const b = q.add(() => { throw new Error('b'); });
    const c = q.add(async () => 'ok');
    await expect(a).rejects.toThrow('a');
    await expect(b).rejects.toThrow('b');
    await expect(c).resolves.toBe('ok');
  });
});

function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('concurrency', () => {
  it('never exceeds the limit and starts in FIFO order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const gates = [0, 1, 2, 3, 4].map(() => deferred());
    const results = gates.map((g, i) =>
      q.add(async () => { started.push(i); await g.promise; return i; }));
    await Promise.resolve();
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    gates[1].resolve();
    await results[1];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    gates.forEach((g) => g.resolve());
    expect(await Promise.all(results)).toEqual([0, 1, 2, 3, 4]);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('a failing task frees its slot', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => { throw new Error('x'); });
    const b = q.add(async () => 'next');
    await expect(a).rejects.toThrow('x');
    await expect(b).resolves.toBe('next');
    expect(q.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when empty', async () => {
    await createQueue({ concurrency: 1 }).onIdle();
  });
  it('waits for running and pending tasks, even failing ones', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = deferred();
    const done: string[] = [];
    q.add(async () => { await g.promise; done.push('a'); });
    q.add(async () => { done.push('b'); throw new Error('b'); }).catch(() => {});
    let idle = false;
    const p = q.onIdle().then(() => { idle = true; });
    await new Promise((r) => setTimeout(r, 5));
    expect(idle).toBe(false);
    g.resolve();
    await p;
    expect(done).toEqual(['a', 'b']);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
  it('can be used again after becoming idle', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(() => 1);
    await q.onIdle();
    await q.add(() => 2);
    await q.onIdle();
  });
  it('resolves all concurrent waiters', async () => {
    const q = createQueue({ concurrency: 1 });
    q.add(() => new Promise((r) => setTimeout(r, 5)));
    await Promise.all([q.onIdle(), q.onIdle()]);
  });
});

describe('slot release', () => {
  it('counts are already updated when the caller sees the result', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(() => 1);
    expect(q.running).toBe(0);
    const failing = q.add(() => { throw new Error('x'); });
    await failing.catch(() => {});
    expect(q.running).toBe(0);
  });
});

describe('validation', () => {
  it('throws RangeError for invalid concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, Infinity, undefined as any, '2' as any]) {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    }
  });
  it('accepts valid concurrency', () => {
    expect(() => createQueue({ concurrency: 1 })).not.toThrow();
  });
});
