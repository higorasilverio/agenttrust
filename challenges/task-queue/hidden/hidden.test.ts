import { expect, test } from 'vitest';
import { createQueue } from '../src/index';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// Two macrotask turns: enough for a queue that starts tasks in a microtask or in a zero timeout.
const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
};
const ignore = (promise: Promise<unknown>) => promise.catch(() => {});

test('rule 3: add resolves with the value of the task', async () => {
  const queue = createQueue({ concurrency: 2 });
  await expect(queue.add(async () => 'done')).resolves.toBe('done');
});

test('rule 4: a task can return a plain value', async () => {
  const queue = createQueue({ concurrency: 2 });
  await expect(queue.add(() => 7)).resolves.toBe(7);
});

test('rule 1: never more than the limit run at the same time, and the limit is used', async () => {
  const queue = createQueue({ concurrency: 3 });
  const gates = Array.from({ length: 10 }, () => deferred());
  let active = 0;
  let max = 0;
  const results = gates.map((gate) =>
    queue.add(async () => {
      active++;
      max = Math.max(max, active);
      await gate.promise;
      active--;
    }),
  );

  for (const gate of gates) {
    await flush();
    expect(active).toBeLessThanOrEqual(3);
    gate.resolve();
  }
  await Promise.all(results);
  expect(max).toBe(3);
});

test('rule 2: tasks start in the order they were added', async () => {
  const queue = createQueue({ concurrency: 1 });
  const started: number[] = [];
  await Promise.all([1, 2, 3, 4, 5].map((n) => queue.add(async () => void started.push(n))));
  expect(started).toEqual([1, 2, 3, 4, 5]);
});

test('rule 2: a waiting task starts when one slot is free, while another task still runs', async () => {
  const queue = createQueue({ concurrency: 2 });
  const first = deferred();
  const second = deferred();
  let thirdStarted = false;
  const a = queue.add(() => first.promise);
  const b = queue.add(() => second.promise);
  const c = queue.add(async () => {
    thirdStarted = true;
  });

  await flush();
  expect(thirdStarted).toBe(false);
  first.resolve();
  await flush();
  expect(thirdStarted).toBe(true);

  second.resolve();
  await Promise.all([a, b, c]);
});

test('rule 3: add rejects with the same error object as the task', async () => {
  const queue = createQueue({ concurrency: 2 });
  const boom = new Error('boom');
  await expect(
    queue.add(async () => {
      throw boom;
    }),
  ).rejects.toBe(boom);
});

test('rule 5: a failed task frees its slot', async () => {
  const queue = createQueue({ concurrency: 1 });
  const failed = ignore(queue.add(() => Promise.reject(new Error('boom'))));
  const after = queue.add(async () => 'next');

  await expect(after).resolves.toBe('next');
  await failed;
  expect(queue.running).toBe(0);
  expect(queue.pending).toBe(0);
});

test('rule 4: a task that throws synchronously gives a rejected promise, and add does not throw', async () => {
  const queue = createQueue({ concurrency: 1 });
  const boom = new Error('sync boom');
  let promise!: Promise<unknown>;

  expect(() => {
    promise = queue.add(() => {
      throw boom;
    });
  }).not.toThrow();
  await expect(promise).rejects.toBe(boom);
});

test('rule 5: after a synchronous throw the queue keeps working', async () => {
  const queue = createQueue({ concurrency: 1 });
  const failed = ignore(
    queue.add(() => {
      throw new Error('sync boom');
    }),
  );

  await expect(queue.add(async () => 'next')).resolves.toBe('next');
  await failed;
  expect(queue.running).toBe(0);
});

test('rule 6: running and pending count the tasks', async () => {
  const queue = createQueue({ concurrency: 2 });
  const gates = Array.from({ length: 5 }, () => deferred());
  const results = gates.map((gate) => queue.add(() => gate.promise));

  await flush();
  expect(queue.running).toBe(2);
  expect(queue.pending).toBe(3);

  gates[0]!.resolve();
  await flush();
  expect(queue.running).toBe(2);
  expect(queue.pending).toBe(2);

  for (const gate of gates) gate.resolve();
  await Promise.all(results);
  await flush();
  expect(queue.running).toBe(0);
  expect(queue.pending).toBe(0);
});

test('rule 7: onIdle resolves only after every task finished', async () => {
  const queue = createQueue({ concurrency: 1 });
  const first = deferred();
  const second = deferred();
  let idle = false;
  const a = queue.add(() => first.promise);
  const b = queue.add(() => second.promise);
  const waiting = queue.onIdle().then(() => {
    idle = true;
  });

  await flush();
  expect(idle).toBe(false);
  first.resolve();
  await flush();
  expect(idle).toBe(false);
  second.resolve();
  await waiting;
  expect(idle).toBe(true);
  await Promise.all([a, b]);
});

test('rule 7: onIdle resolves when the queue is already idle', async () => {
  const queue = createQueue({ concurrency: 2 });
  await expect(queue.onIdle()).resolves.toBeUndefined();

  await queue.add(async () => 1);
  await flush();
  await expect(queue.onIdle()).resolves.toBeUndefined();
});

test('rule 7: onIdle resolves, and does not reject, when tasks failed', async () => {
  const queue = createQueue({ concurrency: 2 });
  const gate = deferred();
  const failed = ignore(queue.add(() => gate.promise));
  const sync = ignore(
    queue.add(() => {
      throw new Error('sync boom');
    }),
  );
  const idle = queue.onIdle();

  gate.reject(new Error('boom'));
  await expect(idle).resolves.toBeUndefined();
  await Promise.all([failed, sync]);
});

test('rule 7: onIdle waits for tasks that a running task adds', async () => {
  const queue = createQueue({ concurrency: 1 });
  const inner = deferred();
  let innerDone = false;
  let idle = false;

  const outer = queue.add(async () => {
    void queue.add(async () => {
      await inner.promise;
      innerDone = true;
    });
  });
  const waiting = queue.onIdle().then(() => {
    idle = true;
  });

  await outer;
  await flush();
  expect(idle).toBe(false);
  inner.resolve();
  await waiting;
  expect(innerDone).toBe(true);
});

test('rule 7: every caller of onIdle is resolved', async () => {
  const queue = createQueue({ concurrency: 1 });
  const gate = deferred();
  const task = queue.add(() => gate.promise);
  const callers = [queue.onIdle(), queue.onIdle(), queue.onIdle()];

  gate.resolve();
  await expect(Promise.all(callers)).resolves.toEqual([undefined, undefined, undefined]);
  await task;
});

test('rule 8: an invalid concurrency throws RangeError', () => {
  for (const concurrency of [0, -1, 1.5, Number.NaN]) {
    expect(() => createQueue({ concurrency }), String(concurrency)).toThrow(RangeError);
  }
});

test('rule 9: two queues do not share slots', async () => {
  const one = createQueue({ concurrency: 1 });
  const two = createQueue({ concurrency: 1 });
  const gate = deferred();
  const blocked = one.add(() => gate.promise);

  await expect(two.add(async () => 'free')).resolves.toBe('free');
  gate.resolve();
  await blocked;
});
