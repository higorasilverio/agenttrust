import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createQueue', () => {
  describe('validation', () => {
    it.each([0, -1, 1.5, NaN, '2' as unknown as number, null as unknown as number])(
      'throws RangeError for invalid concurrency %p',
      (value) => {
        expect(() => createQueue({ concurrency: value })).toThrow(RangeError);
      },
    );

    it('accepts concurrency of 1 and Infinity', () => {
      expect(() => createQueue({ concurrency: 1 })).not.toThrow();
      expect(() => createQueue({ concurrency: Infinity })).not.toThrow();
    });
  });

  it('resolves with the task result', async () => {
    const q = createQueue({ concurrency: 2 });
    await expect(q.add(() => 42)).resolves.toBe(42);
    await expect(q.add(async () => 'ok')).resolves.toBe('ok');
  });

  it('rejects with the task error', async () => {
    const q = createQueue({ concurrency: 1 });
    const err = new Error('boom');
    await expect(q.add(() => Promise.reject(err))).rejects.toBe(err);
    await expect(
      q.add(() => {
        throw err;
      }),
    ).rejects.toBe(err);
  });

  it('never exceeds the concurrency limit', async () => {
    const q = createQueue({ concurrency: 3 });
    let active = 0;
    let maxActive = 0;
    const jobs = Array.from({ length: 10 }, (_, i) =>
      q.add(async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await tick();
        await tick();
        active--;
        return i;
      }),
    );
    const results = await Promise.all(jobs);
    expect(maxActive).toBe(3);
    expect(results).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it('starts tasks in the order they were added', async () => {
    const q = createQueue({ concurrency: 1 });
    const started: number[] = [];
    const jobs = [0, 1, 2, 3].map((i) =>
      q.add(async () => {
        started.push(i);
        await tick();
      }),
    );
    await Promise.all(jobs);
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('one failing task does not block or break the others', async () => {
    const q = createQueue({ concurrency: 1 });
    const bad = q.add(() => {
      throw new Error('fail');
    });
    const good = q.add(() => 'fine');
    await expect(bad).rejects.toThrow('fail');
    await expect(good).resolves.toBe('fine');
    expect(q.running).toBe(0);
    expect(q.pending).toBe(0);
  });

  it('runs a task when a slot is free', async () => {
    const q = createQueue({ concurrency: 5 });
    let called = false;
    const p = q.add(() => {
      called = true;
    });
    await tick();
    expect(called).toBe(true);
    await p;
  });

  describe('running and pending', () => {
    it('reports running and pending counts', async () => {
      const q = createQueue({ concurrency: 2 });
      const gates = [deferred(), deferred(), deferred(), deferred()];
      const jobs = gates.map((g, i) => q.add(() => g.promise.then(() => i)));

      expect(q.running).toBe(2);
      expect(q.pending).toBe(2);

      gates[0].resolve();
      await jobs[0];
      await tick();
      expect(q.running).toBe(2);
      expect(q.pending).toBe(1);

      gates[1].resolve();
      gates[2].resolve();
      gates[3].resolve();
      await Promise.all(jobs);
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
      const done: number[] = [];
      q.add(async () => {
        await tick();
        done.push(1);
      });
      q.add(async () => {
        await tick();
        done.push(2);
      });
      await q.onIdle();
      expect(done).toEqual([1, 2]);
      expect(q.running).toBe(0);
      expect(q.pending).toBe(0);
    });

    it('resolves even when some tasks fail', async () => {
      const q = createQueue({ concurrency: 2 });
      const a = q.add(() => {
        throw new Error('x');
      });
      const b = q.add(() => 1);
      const idle = q.onIdle();
      await Promise.allSettled([a, b]);
      await expect(idle).resolves.toBeUndefined();
    });
  });
});
