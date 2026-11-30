import { describe, expect, it } from 'vitest';
import { createQueue } from '../src/index';

/** A task whose completion is controlled by the test. */
function deferred<T = void>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe('createQueue', () => {
  describe('concurrency validation (rule 8)', () => {
    it.each([0, -1, 1.5, NaN, Infinity, -Infinity])(
      'throws RangeError for %s',
      (concurrency) => {
        expect(() => createQueue({ concurrency })).toThrow(RangeError);
      },
    );

    it('accepts 1', () => {
      expect(() => createQueue({ concurrency: 1 })).not.toThrow();
    });
  });

  describe('concurrency limit (rule 1)', () => {
    it('never runs more than `concurrency` tasks at once', async () => {
      const q = createQueue({ concurrency: 2 });
      let active = 0;
      let maxActive = 0;
      const gates = Array.from({ length: 5 }, () => deferred());

      const promises = gates.map((gate, i) =>
        q.add(async () => {
          active++;
          maxActive = Math.max(maxActive, active);
          await gate.promise;
          active--;
          return i;
        }),
      );

      await flush();
      expect(q.running).toBe(2);
      expect(q.pending).toBe(3);

      for (const gate of gates) gate.resolve();
      await expect(Promise.all(promises)).resolves.toEqual([0, 1, 2, 3, 4]);
      expect(maxActive).toBe(2);
    });
  });

  describe('start order (rule 2)', () => {
    it('starts tasks in insertion order', async () => {
      const q = createQueue({ concurrency: 1 });
      const started: number[] = [];
      const promises = [0, 1, 2, 3].map((i) =>
        q.add(async () => {
          started.push(i);
          await flush();
        }),
      );
      await Promise.all(promises);
      expect(started).toEqual([0, 1, 2, 3]);
    });

    it('starts a waiting task as soon as one slot frees, without waiting for others', async () => {
      const q = createQueue({ concurrency: 2 });
      const slow = deferred();
      const fast = deferred();
      const next = deferred();
      const startedNext = { value: false };

      q.add(() => slow.promise);
      q.add(() => fast.promise);
      q.add(() => {
        startedNext.value = true;
        return next.promise;
      });

      expect(startedNext.value).toBe(false);
      fast.resolve();
      await flush();
      expect(startedNext.value).toBe(true);
      expect(q.running).toBe(2);
      expect(q.pending).toBe(0);

      slow.resolve();
      next.resolve();
      await q.onIdle();
    });
  });

  describe('add() results (rule 3 and 4)', () => {
    it('resolves with the task value', async () => {
      const q = createQueue({ concurrency: 1 });
      await expect(q.add(() => 42)).resolves.toBe(42);
    });

    it('resolves with the value of a returned promise', async () => {
      const q = createQueue({ concurrency: 1 });
      await expect(q.add(async () => 'ok')).resolves.toBe('ok');
    });

    it('rejects with the same error object when the task rejects', async () => {
      const q = createQueue({ concurrency: 1 });
      const err = new Error('boom');
      await expect(
        q.add(() => Promise.reject(err)),
      ).rejects.toBe(err);
    });

    it('rejects with the same error object when the task throws synchronously', async () => {
      const q = createQueue({ concurrency: 1 });
      const err = new Error('sync boom');
      const p = q.add((): number => {
        throw err;
      });
      await expect(p).rejects.toBe(err);
    });

    it('add never throws because of the task', () => {
      const q = createQueue({ concurrency: 1 });
      let result: Promise<unknown> | undefined;
      expect(() => {
        result = q.add((): number => {
          throw new Error('x');
        });
      }).not.toThrow();
      expect(result).toBeInstanceOf(Promise);
      return result!.catch(() => undefined);
    });
  });

  describe('failed tasks (rule 5)', () => {
    it('frees the slot and keeps running later tasks', async () => {
      const q = createQueue({ concurrency: 1 });
      const failing = q.add(() => {
        throw new Error('fail');
      });
      const after = q.add(() => 'still works');

      await expect(failing).rejects.toThrow('fail');
      await expect(after).resolves.toBe('still works');
    });
  });

  describe('running and pending (rule 6)', () => {
    it('reports zero for a fresh queue', () => {
      const q = createQueue({ concurrency: 3 });
      expect(q.running).toBe(0);
      expect(q.pending).toBe(0);
    });

    it('counts running and waiting tasks, and decreases as they finish', async () => {
      const q = createQueue({ concurrency: 1 });
      const gate1 = deferred();
      const gate2 = deferred();

      const p1 = q.add(() => gate1.promise);
      const p2 = q.add(() => gate2.promise);

      expect(q.running).toBe(1);
      expect(q.pending).toBe(1);

      gate1.resolve();
      await p1;
      await flush();
      expect(q.running).toBe(1);
      expect(q.pending).toBe(0);

      gate2.resolve();
      await p2;
      expect(q.running).toBe(0);
      expect(q.pending).toBe(0);
    });

    it('does not count a task as running after it failed', async () => {
      const q = createQueue({ concurrency: 1 });
      const p = q.add(async () => {
        throw new Error('nope');
      });
      await expect(p).rejects.toThrow();
      expect(q.running).toBe(0);
    });
  });

  describe('onIdle (rule 7)', () => {
    it('resolves immediately when the queue is already idle', async () => {
      const q = createQueue({ concurrency: 2 });
      await expect(q.onIdle()).resolves.toBeUndefined();
    });

    it('resolves after all running and waiting tasks finish', async () => {
      const q = createQueue({ concurrency: 1 });
      const done: string[] = [];
      q.add(async () => {
        await flush();
        done.push('a');
      });
      q.add(async () => {
        await flush();
        done.push('b');
      });
      await q.onIdle();
      expect(done).toEqual(['a', 'b']);
      expect(q.running).toBe(0);
      expect(q.pending).toBe(0);
    });

    it('resolves, and never rejects, when tasks failed', async () => {
      const q = createQueue({ concurrency: 2 });
      q.add(() => {
        throw new Error('a');
      }).catch(() => undefined);
      q.add(async () => {
        throw new Error('b');
      }).catch(() => undefined);
      await expect(q.onIdle()).resolves.toBeUndefined();
    });

    it('waits for tasks added by a running task', async () => {
      const q = createQueue({ concurrency: 1 });
      const order: string[] = [];
      q.add(async () => {
        order.push('parent');
        q.add(async () => {
          await flush();
          order.push('child');
        });
      });
      await q.onIdle();
      expect(order).toEqual(['parent', 'child']);
      expect(q.running).toBe(0);
      expect(q.pending).toBe(0);
    });

    it('gives every caller a promise that resolves', async () => {
      const q = createQueue({ concurrency: 1 });
      const gate = deferred();
      q.add(() => gate.promise);
      const waiters = [q.onIdle(), q.onIdle(), q.onIdle()];
      gate.resolve();
      await expect(Promise.all(waiters)).resolves.toEqual([
        undefined,
        undefined,
        undefined,
      ]);
    });
  });

  describe('independent state (rule 9)', () => {
    it('two queues do not share running or pending counts', async () => {
      const a = createQueue({ concurrency: 1 });
      const b = createQueue({ concurrency: 1 });
      const gateA = deferred();
      const gateB = deferred();

      a.add(() => gateA.promise);
      a.add(() => gateA.promise);
      b.add(() => gateB.promise);

      expect(a.running).toBe(1);
      expect(a.pending).toBe(1);
      expect(b.running).toBe(1);
      expect(b.pending).toBe(0);

      gateA.resolve();
      gateB.resolve();
      await Promise.all([a.onIdle(), b.onIdle()]);
    });

    it('a queue is not blocked by another queue at its limit', async () => {
      const a = createQueue({ concurrency: 1 });
      const b = createQueue({ concurrency: 1 });
      const gate = deferred();
      a.add(() => gate.promise);
      await expect(b.add(() => 'free')).resolves.toBe('free');
      gate.resolve();
      await a.onIdle();
    });
  });
});
