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

type Waiting = {
  start: () => void;
};

export function createQueue(options: QueueOptions): Queue {
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  const waiting: Waiting[] = [];
  let runningCount = 0;
  let idleWaiters: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (runningCount === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function pump(): void {
    while (runningCount < concurrency && waiting.length > 0) {
      const next = waiting.shift()!;
      runningCount++;
      next.start();
    }
  }

  function add<T>(task: Task<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      waiting.push({
        start: () => {
          // Wrapping in a promise turns synchronous throws into rejections too.
          new Promise<T>((res) => res(task())).then(
            (value) => {
              runningCount--;
              resolve(value);
              pump();
              notifyIdleIfDone();
            },
            (error: unknown) => {
              runningCount--;
              reject(error);
              pump();
              notifyIdleIfDone();
            },
          );
        },
      });
      pump();
    });
  }

  function onIdle(): Promise<void> {
    if (runningCount === 0 && waiting.length === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      idleWaiters.push(resolve);
    });
  }

  return {
    add,
    onIdle,
    get running() {
      return runningCount;
    },
    get pending() {
      return waiting.length;
    },
  };
}
