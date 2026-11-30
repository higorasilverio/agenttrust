import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

describe('createQueue', () => {
  it('rejects invalid concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, undefined as any, '2' as any]) {
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
    }
  });

  it('returns results and errors', async () => {
    const q = createQueue({ concurrency: 1 });
    await expect(q.add(() => 5)).resolves.toBe(5);
    await expect(q.add(async () => 6)).resolves.toBe(6);
    await expect(q.add(() => Promise.reject(new Error('x')))).rejects.toThrow('x');
    await expect(
      q.add(() => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
  });

  it('limits concurrency and keeps order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const gates = [defer(), defer(), defer(), defer()];
    const ps = gates.map((g, i) =>
      q.add(async () => {
        started.push(i);
        await g.promise;
        return i;
      }),
    );
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    gates[1].resolve();
    await ps[1];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(1);
    gates[0].resolve();
    gates[2].resolve();
    gates[3].resolve();
    expect(await Promise.all(ps)).toEqual([0, 1, 2, 3]);
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('failure does not block others', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('boom');
    });
    const b = q.add(() => 'ok');
    await expect(a).rejects.toThrow('boom');
    await expect(b).resolves.toBe('ok');
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('onIdle waits for everything and resolves when empty', async () => {
    const q = createQueue({ concurrency: 2 });
    await q.onIdle();
    let done = 0;
    for (let i = 0; i < 5; i++) {
      q.add(
        () =>
          new Promise<void>((r) =>
            setTimeout(() => {
              done++;
              r();
            }, 5),
          ),
      );
    }
    await q.onIdle();
    expect(done).toBe(5);
  });
});
