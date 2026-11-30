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
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  // Start functions for tasks that are waiting, in insertion order.
  const waiting: Array<() => void> = [];
  let running = 0;
  let idleWaiters: Array<() => void> = [];

  function resolveIdleWaiters(): void {
    if (running === 0 && waiting.length === 0 && idleWaiters.length > 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function drain(): void {
    while (running < concurrency && waiting.length > 0) {
      const start = waiting.shift()!;
      running++;
      start();
    }
    resolveIdleWaiters();
  }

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
              running--;
              drain();
            });
        });
        drain();
      });
    },

    onIdle(): Promise<void> {
      if (running === 0 && waiting.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
      });
    },

    get running(): number {
      return running;
    },

    get pending(): number {
      return waiting.length;
    },
  };
}
