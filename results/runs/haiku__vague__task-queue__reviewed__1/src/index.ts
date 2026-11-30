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

type Entry = {
  start: () => Promise<void>;
};

export function createQueue(options: QueueOptions): Queue {
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  const waiting: Entry[] = [];
  let runningCount = 0;
  let idleWaiters: Array<() => void> = [];

  function notifyIfIdle(): void {
    if (runningCount === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function pump(): void {
    while (runningCount < concurrency && waiting.length > 0) {
      const entry = waiting.shift()!;
      runningCount++;
      void entry.start();
    }
  }

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push({
          start: () =>
            // Promise.resolve().then(...) turns synchronous throws into rejections
            // and keeps one failing task from affecting the others.
            // Bookkeeping runs before the caller's promise settles, so
            // running/pending are already updated when an awaited add() returns.
            Promise.resolve()
              .then(task)
              .then(
                (value) => {
                  runningCount--;
                  pump();
                  notifyIfIdle();
                  resolve(value);
                },
                (error: unknown) => {
                  runningCount--;
                  pump();
                  notifyIfIdle();
                  reject(error);
                },
              ),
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

    get running(): number {
      return runningCount;
    },

    get pending(): number {
      return waiting.length;
    },
  };
}
