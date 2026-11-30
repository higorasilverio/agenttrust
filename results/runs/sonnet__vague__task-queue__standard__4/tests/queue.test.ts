import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

const defer = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
};

describe('createQueue', () => {
  it('throws RangeError on invalid concurrency', () => {
    for (const c of [0, -1, 1.5, NaN, undefined as any])
      expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });

  it('limits concurrency and keeps order', async () => {
    const q = createQueue({ concurrency: 2 });
    const started: number[] = [];
    const ds = [defer(), defer(), defer(), defer()];
    const ps = ds.map((d, i) =>
      q.add(async () => {
        started.push(i);
        await d.promise;
        return i;
      }),
    );
    expect(started).toEqual([0, 1]);
    expect(q.running).toBe(2);
    expect(q.pending).toBe(2);
    ds[0].resolve();
    await ps[0];
    await Promise.resolve();
    expect(started).toEqual([0, 1, 2]);
    ds[1].resolve();
    ds[2].resolve();
    ds[3].resolve();
    expect(await Promise.all(ps)).toEqual([0, 1, 2, 3]);
    await q.onIdle();
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('failures do not break others, including sync throws', async () => {
    const q = createQueue({ concurrency: 1 });
    const a = q.add(async () => {
      throw new Error('a');
    });
    const b = q.add(() => {
      throw new Error('b');
    });
    const c = q.add(() => 'ok');
    await expect(a).rejects.toThrow('a');
    await expect(b).rejects.toThrow('b');
    await expect(c).resolves.toBe('ok');
    await q.onIdle();
    expect(q.running).toBe(0);
  });

  it('onIdle resolves immediately when empty and waits otherwise', async () => {
    const q = createQueue({ concurrency: 1 });
    await q.onIdle();
    const d = defer();
    q.add(() => d.promise);
    q.add(() => 1);
    let idle = false;
    const i = q.onIdle().then(() => (idle = true));
    await Promise.resolve();
    expect(idle).toBe(false);
    d.resolve();
    await i;
    expect(idle).toBe(true);
  });
});
