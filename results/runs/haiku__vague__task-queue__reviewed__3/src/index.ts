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
  run: () => void;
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
  let idleResolvers: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (runningCount === 0 && waiting.length === 0) {
      const resolvers = idleResolvers;
      idleResolvers = [];
      for (const resolve of resolvers) resolve();
    }
  }

  function drain(): void {
    while (runningCount < concurrency && waiting.length > 0) {
      const next = waiting.shift() as Entry;
      runningCount++;
      next.run();
    }
    notifyIdleIfDone();
  }

  function add<T>(task: Task<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      waiting.push({
        run: () => {
          let result: Promise<T>;
          try {
            result = Promise.resolve(task());
          } catch (error) {
            result = Promise.reject(error);
          }
          result.then(
            (value) => {
              runningCount--;
              resolve(value);
              drain();
            },
            (error: unknown) => {
              runningCount--;
              reject(error);
              drain();
            },
          );
        },
      });
      drain();
    });
  }

  function onIdle(): Promise<void> {
    if (runningCount === 0 && waiting.length === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      idleResolvers.push(resolve);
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
