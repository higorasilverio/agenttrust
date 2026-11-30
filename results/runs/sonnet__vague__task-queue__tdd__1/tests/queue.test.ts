import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = <T = void>() => {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity, '2' as any, undefined as any])('throws RangeError for %s', (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });
});

describe('results', () => {
  it('resolves with sync and async results', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 'a')).toBe('a');
  });
  it('rejects with the task error, including sync throws', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(async () => { throw new Error('x'); })).rejects.toThrow('x');
    await expect(q.add(() => { throw new Error('y'); })).rejects.toThrow('y');
  });
});

describe('concurrency and order', () => {
  it('never runs more than concurrency tasks and starts them in order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ds = [0, 1, 2, 3, 4].map(() => deferred());
    let active = 0;
    let max = 0;
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        active++;
        max = Math.max(max, active);
        await d.promise;
        active--;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    ds[1].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    ds.forEach((d) => d.resolve());
    await Promise.all(ps);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(max).toBe(2);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });
});

describe('failures', () => {
  it('a failing task does not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => { throw new Error('boom'); });
    const b = q.add(() => 'ok');
    const c = q.add(() => { throw new Error('sync'); });
    const d = q.add(() => 'ok2');
    await expect(a).rejects.toThrow('boom');
    await expect(b).resolves.toBe('ok');
    await expect(c).rejects.toThrow('sync');
    await expect(d).resolves.toBe('ok2');
    expect(q.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when empty', async () => {
    await createQueue({ concurrency: 1 }).onIdle();
  });
  it('waits for running and pending tasks, even failing ones', async () => {
    const q = createQueue({ concurrency: 1 });
    const d1 = deferred();
    const d2 = deferred();
    q.add(() => d1.promise);
    q.add(() => d2.promise).catch(() => {});
    let idle = false;
    const p = q.onIdle().then(() => { idle = true; });
    d1.resolve();
    await tick();
    expect(idle).toBe(false);
    d2.reject(new Error('x'));
    await p;
    expect(idle).toBe(true);
  });
  it('can be reused after becoming idle', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(() => 1);
    await q.onIdle();
    const d = deferred();
    q.add(() => d.promise);
    let idle = false;
    const p = q.onIdle().then(() => { idle = true; });
    await tick();
    expect(idle).toBe(false);
    d.resolve();
    await p;
  });
});
