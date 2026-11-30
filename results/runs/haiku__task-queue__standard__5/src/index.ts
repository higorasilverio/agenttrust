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
  const concurrency = options.concurrency;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be an integer >= 1, got ${String(concurrency)}`,
    );
  }

  // Each entry starts one waiting task. Entries are kept in add order.
  const waiting: Array<() => void> = [];
  // Resolvers of onIdle() callers waiting for the queue to become idle.
  const idleWaiters: Array<() => void> = [];
  let running = 0;

  function notifyIdle(): void {
    if (running === 0 && waiting.length === 0) {
      for (const resolve of idleWaiters.splice(0)) resolve();
    }
  }

  function pump(): void {
    while (running < concurrency && waiting.length > 0) {
      const start = waiting.shift()!;
      running++;
      start();
    }
    notifyIdle();
  }

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          let result: Promise<T>;
          try {
            result = Promise.resolve(task());
          } catch (error) {
            // A synchronous throw is a failed task, not an exception from add().
            result = Promise.reject(error);
          }
          const finish = (): void => {
            running--;
            pump();
          };
          result.then(
            (value) => {
              resolve(value);
              finish();
            },
            (error: unknown) => {
              reject(error);
              finish();
            },
          );
        });
        pump();
      });
    },

    onIdle(): Promise<void> {
      if (running === 0 && waiting.length === 0) return Promise.resolve();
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
