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

type Job = () => void;

export function createQueue(options: QueueOptions): Queue {
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  const waiting: Job[] = [];
  let runningCount = 0;
  let idleWaiters: Array<() => void> = [];

  const notifyIdleIfDone = () => {
    if (runningCount === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  };

  const pump = () => {
    while (runningCount < concurrency && waiting.length > 0) {
      const next = waiting.shift() as Job;
      runningCount++;
      next();
    }
  };

  const onTaskSettled = () => {
    runningCount--;
    pump();
    notifyIdleIfDone();
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          // Wrapping in a promise also catches synchronous throws from the task.
          new Promise<T>((res) => res(task())).then(
            (value) => {
              onTaskSettled();
              resolve(value);
            },
            (error: unknown) => {
              onTaskSettled();
              reject(error);
            },
          );
        });
        pump();
      });
    },

    onIdle(): Promise<void> {
      if (runningCount === 0 && waiting.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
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
