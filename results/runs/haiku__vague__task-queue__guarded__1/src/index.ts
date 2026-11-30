export type Task<T> = () => Promise<T> | T;

export type QueueOptions = {
  /** Max number of tasks that run at the same time. */
  concurrency: number;
};

export type Queue = {
  /** Resolves or rejects with the outcome of the task. */
  add<T>(task: Task<T>): Promise<T>;
  /** Resolves when no task is running and no task is waiting. */
  onIdle(): Promise<void>;
  /** Tasks that started and did not finish yet. */
  readonly running: number;
  /** Tasks that wait for a free slot. */
  readonly pending: number;
};

export function createQueue(options: QueueOptions): Queue {
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(`concurrency must be a positive integer, got ${String(concurrency)}`);
  }

  let running = 0;
  // Each entry starts one waiting task when a slot is free, in FIFO order.
  const waiting: Array<() => void> = [];
  let idleWaiters: Array<() => void> = [];

  const notifyIdleIfDone = () => {
    if (running === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  };

  const startNext = () => {
    while (running < concurrency && waiting.length > 0) {
      const start = waiting.shift()!;
      running++;
      start();
    }
  };

  const add = <T>(task: Task<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const start = () => {
        Promise.resolve()
          .then(() => task())
          .then(resolve, reject)
          .finally(() => {
            running--;
            startNext();
            notifyIdleIfDone();
          });
      };
      waiting.push(start);
      startNext();
    });

  return {
    add,
    onIdle() {
      if (running === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
    get running() {
      return running;
    },
    get pending() {
      return waiting.length;
    },
  };
}
