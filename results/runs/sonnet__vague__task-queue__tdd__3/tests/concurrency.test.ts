import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => { resolve = res; });
  return { promise, resolve };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('concurrency', () => {
  it('never exceeds the limit and starts in insertion order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ds = [0, 1, 2, 3, 4].map(() => deferred());
    let active = 0;
    let max = 0;
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        max = Math.max(max, ++active);
        await d.promise;
        active--;
      }),
    );
    await tick();
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    ds[0].resolve();
    await tick();
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    ds.forEach((d) => d.resolve());
    await Promise.all(ps);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(max).toBe(2);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('a failing task does not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const bad = q.add(async () => { throw new Error('boom'); });
    const badSync = q.add(() => { throw new Error('sync'); });
    const good = q.add(() => 'ok');
    await expect(bad).rejects.toThrow('boom');
    await expect(badSync).rejects.toThrow('sync');
    await expect(good).resolves.toBe('ok');
    expect(q.running).toBe(0);
  });
});

describe('onIdle', () => {
  it('resolves immediately when empty', async () => {
    await createQueue({ concurrency: 1 }).onIdle();
  });
  it('waits for running and pending tasks, even failing ones', async () => {
    const q = createQueue({ concurrency: 1 });
    const d = deferred();
    const p1 = q.add(() => d.promise);
    const p2 = q.add(async () => { throw new Error('f'); });
    p2.catch(() => {});
    let idle = false;
    const idleP = q.onIdle().then(() => { idle = true; });
    await tick();
    expect(idle).toBe(false);
    d.resolve();
    await idleP;
    expect(idle).toBe(true);
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
    await p1;
  });
  it('can be reused after idle', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.add(() => 1);
    await q.onIdle();
    expect(await q.add(() => 2)).toBe(2);
    await q.onIdle();
  });
});
