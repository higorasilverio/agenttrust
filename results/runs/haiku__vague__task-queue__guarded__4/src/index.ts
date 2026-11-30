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
  const { concurrency } = options;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(`concurrency must be a positive integer, got ${String(concurrency)}`);
  }

  let runningCount = 0;
  // Start functions for tasks that are waiting for a free slot, in add order.
  const waiting: Array<() => void> = [];
  // Resolvers of onIdle() callers waiting for the queue to drain.
  const idleWaiters: Array<() => void> = [];

  const drain = () => {
    while (runningCount < concurrency && waiting.length > 0) {
      const start = waiting.shift()!;
      runningCount++;
      start();
    }
    if (runningCount === 0 && waiting.length === 0) {
      for (const resolve of idleWaiters.splice(0)) resolve();
    }
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          let outcome: Promise<T>;
          try {
            outcome = Promise.resolve(task());
          } catch (error) {
            outcome = Promise.reject(error);
          }
          outcome
            .then(resolve, reject)
            .finally(() => {
              runningCount--;
              drain();
            });
        });
        drain();
      });
    },

    onIdle(): Promise<void> {
      return new Promise<void>((resolve) => {
        if (runningCount === 0 && waiting.length === 0) {
          resolve();
        } else {
          idleWaiters.push(resolve);
        }
      });
    },

    get running() {
      return runningCount;
    },

    get pending() {
      return waiting.length;
    },
  };
}
