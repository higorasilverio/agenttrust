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
    throw new RangeError(`concurrency must be a positive integer, got ${concurrency}`);
  }

  let running = 0;
  // Each entry starts one waiting task and resolves when that task has settled.
  const waiting: Array<() => Promise<void>> = [];
  let idleResolvers: Array<() => void> = [];

  const notifyIdle = () => {
    if (running === 0 && waiting.length === 0) {
      const resolvers = idleResolvers;
      idleResolvers = [];
      resolvers.forEach((resolve) => resolve());
    }
  };

  const pump = () => {
    while (running < concurrency && waiting.length > 0) {
      const start = waiting.shift()!;
      running++;
      start().finally(() => {
        running--;
        pump();
        notifyIdle();
      });
    }
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(async () => {
          try {
            resolve(await task());
          } catch (error) {
            reject(error);
          }
        });
        pump();
      });
    },

    onIdle(): Promise<void> {
      if (running === 0 && waiting.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => idleResolvers.push(resolve));
    },

    get running() {
      return running;
    },

    get pending() {
      return waiting.length;
    },
  };
}
