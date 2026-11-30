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

describe('validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for %s', (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });
});

describe('results', () => {
  it('resolves with task result (sync and async)', async () => {
    const q = createQueue({ concurrency: 2 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 'a')).toBe('a');
  });
  it('rejects with task error, including sync throws', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(
      q.add(async () => {
        throw new Error('x');
      }),
    ).rejects.toThrow('x');
    await expect(
      q.add(() => {
        throw new Error('y');
      }),
    ).rejects.toThrow('y');
  });
});

describe('concurrency', () => {
  it('never exceeds the limit and starts in order', async () => {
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
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(3);
    gates[1].resolve();
    await results[1];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);
    gates.forEach((g) => g.resolve());
    expect(await Promise.all(results)).toEqual([0, 1, 2, 3, 4]);
    expect(started).toEqual([0, 1, 2, 3, 4]);
    expect(max).toBe(2);
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('a failing task does not block or break others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('boom');
    });
    const b = q.add(() => {
      throw new Error('sync');
    });
    const c = q.add(() => 'ok');
    await expect(a).rejects.toThrow('boom');
    await expect(b).rejects.toThrow('sync');
    expect(await c).toBe('ok');
    await q.onIdle();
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
    q.add(() => g.promise).catch(() => {});
    q.add(async () => {
      throw new Error('x');
    }).catch(() => {});
    let idle = false;
    const p = q.onIdle().then(() => {
      idle = true;
    });
    await Promise.resolve();
    expect(idle).toBe(false);
    g.resolve();
    await p;
    expect(idle).toBe(true);
    expect(q.pending).toBe(0);
  });
  it('supports multiple waiters and reuse', async () => {
    const q = createQueue({ concurrency: 1 });
    const g = deferred();
    q.add(() => g.promise);
    const w = [q.onIdle(), q.onIdle()];
    g.resolve();
    await Promise.all(w);
    expect(await q.add(() => 5)).toBe(5);
    await q.onIdle();
  });
});
