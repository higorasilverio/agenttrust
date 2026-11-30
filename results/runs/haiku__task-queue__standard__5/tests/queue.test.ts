import { describe, expect, it } from 'vitest';
import { createQueue } from '../src/index';

/** A task that waits until the test calls its resolve function. */
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** Lets pending promise callbacks run. */
const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('createQueue', () => {
  describe('concurrency limit (rule 1)', () => {
    it('never runs more than `concurrency` tasks at once', async () => {
      const queue = createQueue({ concurrency: 2 });
      let active = 0;
      let maxActive = 0;

      const task = async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await flush();
        active--;
      };

      await Promise.all([1, 2, 3, 4, 5, 6].map(() => queue.add(task)));
      expect(maxActive).toBe(2);
    });

    it('runs tasks one at a time with concurrency 1', async () => {
      const queue = createQueue({ concurrency: 1 });
      let active = 0;
      let maxActive = 0;
      const task = async () => {
        active++;
        maxActive = Math.max(maxActive, active);
        await flush();
        active--;
      };
      await Promise.all([queue.add(task), queue.add(task), queue.add(task)]);
      expect(maxActive).toBe(1);
    });
  });

  describe('start order (rule 2)', () => {
    it('starts tasks in the order they were added', async () => {
      const queue = createQueue({ concurrency: 2 });
      const started: number[] = [];
      const gates = [deferred(), deferred(), deferred(), deferred()];

      const promises = gates.map((gate, i) =>
        queue.add(async () => {
          started.push(i);
          await gate.promise;
          return i;
        }),
      );

      expect(started).toEqual([0, 1]);
      gates[0].resolve();
      await flush();
      expect(started).toEqual([0, 1, 2]);
      gates[1].resolve();
      await flush();
      expect(started).toEqual([0, 1, 2, 3]);
      gates.forEach((g) => g.resolve());
      await Promise.all(promises);
    });

    it('starts a waiting task as soon as one slot frees, not when all running tasks finish', async () => {
      const queue = createQueue({ concurrency: 2 });
      const slow = deferred();
      const fast = deferred();
      const third = deferred();
      let thirdStarted = false;

      const p1 = queue.add(() => slow.promise);
      const p2 = queue.add(() => fast.promise);
      const p3 = queue.add(() => {
        thirdStarted = true;
        return third.promise;
      });

      expect(thirdStarted).toBe(false);
      fast.resolve();
      await flush();
      expect(thirdStarted).toBe(true);
      expect(queue.running).toBe(2); // slow and third

      slow.resolve();
      third.resolve();
      await Promise.all([p1, p2, p3]);
    });
  });

  describe('results and errors (rules 3 and 4)', () => {
    it('resolves with the value of a synchronous task', async () => {
      const queue = createQueue({ concurrency: 1 });
      await expect(queue.add(() => 42)).resolves.toBe(42);
    });

    it('resolves with the value of an async task', async () => {
      const queue = createQueue({ concurrency: 1 });
      await expect(queue.add(async () => 'done')).resolves.toBe('done');
    });

    it('rejects with the same error object when a task rejects', async () => {
      const queue = createQueue({ concurrency: 1 });
      const error = new Error('boom');
      const promise = queue.add(async () => {
        throw error;
      });
      await expect(promise).rejects.toBe(error);
    });

    it('rejects with the same error object when a task throws synchronously', async () => {
      const queue = createQueue({ concurrency: 1 });
      const error = new Error('sync boom');
      const promise = queue.add((): number => {
        throw error;
      });
      await expect(promise).rejects.toBe(error);
    });

    it('does not throw from add() when the task throws synchronously', () => {
      const queue = createQueue({ concurrency: 1 });
      let promise: Promise<unknown> | undefined;
      expect(() => {
        promise = queue.add((): number => {
          throw new Error('nope');
        });
      }).not.toThrow();
      expect(promise).toBeInstanceOf(Promise);
      return promise!.catch(() => undefined);
    });
  });

  describe('failed tasks free their slot (rule 5)', () => {
    it('keeps running queued tasks after a task fails', async () => {
      const queue = createQueue({ concurrency: 1 });
      const failing = queue.add(async () => {
        throw new Error('fail');
      });
      const after = queue.add(async () => 'ok');

      await expect(failing).rejects.toThrow('fail');
      await expect(after).resolves.toBe('ok');
    });

    it('frees the slot after a synchronous throw', async () => {
      const queue = createQueue({ concurrency: 1 });
      const failing = queue.add((): number => {
        throw new Error('sync');
      });
      const after = queue.add(() => 'next');

      await expect(failing).rejects.toThrow('sync');
      await expect(after).resolves.toBe('next');
      expect(queue.running).toBe(0);
    });
  });

  describe('running and pending (rule 6)', () => {
    it('reports running and pending counts', async () => {
      const queue = createQueue({ concurrency: 2 });
      const gates = [deferred(), deferred(), deferred()];
      expect(queue.running).toBe(0);
      expect(queue.pending).toBe(0);

      const promises = gates.map((g) => queue.add(() => g.promise));
      expect(queue.running).toBe(2);
      expect(queue.pending).toBe(1);

      gates[0].resolve();
      await flush();
      expect(queue.running).toBe(2);
      expect(queue.pending).toBe(0);

      gates.forEach((g) => g.resolve());
      await Promise.all(promises);
      expect(queue.running).toBe(0);
      expect(queue.pending).toBe(0);
    });

    it('does not count a task as running before it starts', () => {
      const queue = createQueue({ concurrency: 1 });
      const gate = deferred();
      queue.add(() => gate.promise);
      queue.add(() => 'later');
      expect(queue.running).toBe(1);
      expect(queue.pending).toBe(1);
      gate.resolve();
    });
  });

  describe('onIdle (rule 7)', () => {
    it('resolves immediately when the queue is already idle', async () => {
      const queue = createQueue({ concurrency: 1 });
      await expect(queue.onIdle()).resolves.toBeUndefined();
    });

    it('resolves only after running and waiting tasks are done', async () => {
      const queue = createQueue({ concurrency: 1 });
      const gate = deferred();
      let finished = 0;
      queue.add(async () => {
        await gate.promise;
        finished++;
      });
      queue.add(async () => {
        finished++;
      });

      let idle = false;
      const idlePromise = queue.onIdle().then(() => {
        idle = true;
      });
      await flush();
      expect(idle).toBe(false);

      gate.resolve();
      await idlePromise;
      expect(finished).toBe(2);
      expect(queue.running).toBe(0);
      expect(queue.pending).toBe(0);
    });

    it('resolves, and does not reject, when tasks failed', async () => {
      const queue = createQueue({ concurrency: 2 });
      const failing = queue.add(async () => {
        throw new Error('x');
      });
      const failingSync = queue.add((): number => {
        throw new Error('y');
      });
      await expect(queue.onIdle()).resolves.toBeUndefined();
      await expect(failing).rejects.toThrow('x');
      await expect(failingSync).rejects.toThrow('y');
    });

    it('waits for tasks added by a running task', async () => {
      const queue = createQueue({ concurrency: 1 });
      const log: string[] = [];
      const gate = deferred();

      queue.add(async () => {
        log.push('parent');
        queue.add(async () => {
          await gate.promise;
          log.push('child');
        });
      });

      let idle = false;
      const idlePromise = queue.onIdle().then(() => {
        idle = true;
      });
      await flush();
      await flush();
      expect(log).toEqual(['parent']);
      expect(idle).toBe(false);

      gate.resolve();
      await idlePromise;
      expect(log).toEqual(['parent', 'child']);
    });

    it('resolves every caller of onIdle()', async () => {
      const queue = createQueue({ concurrency: 1 });
      const gate = deferred();
      queue.add(() => gate.promise);

      const callers = [queue.onIdle(), queue.onIdle(), queue.onIdle()];
      gate.resolve();
      await expect(Promise.all(callers)).resolves.toEqual([
        undefined,
        undefined,
        undefined,
      ]);
    });
  });

  describe('option validation (rule 8)', () => {
    it.each([0, -1, 1.5, NaN, Infinity, -Infinity])(
      'throws RangeError for concurrency %s',
      (concurrency) => {
        expect(() => createQueue({ concurrency })).toThrow(RangeError);
      },
    );

    it('accepts concurrency 1', () => {
      expect(() => createQueue({ concurrency: 1 })).not.toThrow();
    });

    it('accepts a large integer concurrency', () => {
      expect(() => createQueue({ concurrency: 1000 })).not.toThrow();
    });
  });

  describe('independent state (rule 9)', () => {
    it('keeps the state of each queue separate', async () => {
      const a = createQueue({ concurrency: 1 });
      const b = createQueue({ concurrency: 1 });
      const gate = deferred();

      a.add(() => gate.promise);
      a.add(() => 'waiting');

      expect(a.running).toBe(1);
      expect(a.pending).toBe(1);
      expect(b.running).toBe(0);
      expect(b.pending).toBe(0);

      await expect(b.onIdle()).resolves.toBeUndefined();

      gate.resolve();
      await a.onIdle();
    });
  });
});
