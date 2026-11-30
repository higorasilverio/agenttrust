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
  const limit = options.concurrency;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`concurrency must be a positive integer, got ${limit}`);
  }

  const waiting: Array<() => void> = [];
  const idleWaiters: Array<() => void> = [];
  let runningCount = 0;

  const notifyIdle = () => {
    if (runningCount === 0 && waiting.length === 0) {
      idleWaiters.splice(0).forEach((resolve) => resolve());
    }
  };

  const next = () => {
    while (runningCount < limit && waiting.length > 0) {
      runningCount++;
      waiting.shift()!();
    }
    notifyIdle();
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(() => {
              runningCount--;
              next();
            });
        });
        next();
      });
    },
    onIdle(): Promise<void> {
      if (runningCount === 0 && waiting.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
    get running() {
      return runningCount;
    },
    get pending() {
      return waiting.length;
    },
  };
}
