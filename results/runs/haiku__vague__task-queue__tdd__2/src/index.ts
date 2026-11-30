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

type Entry = () => Promise<void>;

export function createQueue(options: QueueOptions): Queue {
  const { concurrency } = options;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(`concurrency must be a positive integer, got ${concurrency}`);
  }

  const waiting: Entry[] = [];
  let active = 0;
  let idleWaiters: Array<() => void> = [];

  const notifyIfIdle = () => {
    if (active === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const w of waiters) w();
    }
  };

  const next = () => {
    while (active < concurrency && waiting.length > 0) {
      const entry = waiting.shift()!;
      active++;
      void entry().finally(() => {
        active--;
        next();
        notifyIfIdle();
      });
    }
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(async () => {
          try {
            resolve(await task());
          } catch (err) {
            reject(err);
          }
        });
        next();
      });
    },
    onIdle(): Promise<void> {
      if (active === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
    get running() {
      return active;
    },
    get pending() {
      return waiting.length;
    },
  };
}
