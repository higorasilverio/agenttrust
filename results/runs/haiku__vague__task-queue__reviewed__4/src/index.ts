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
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  // Each entry starts one waiting task. Kept in insertion order (FIFO).
  const waiting: Array<() => void> = [];
  let active = 0;
  let idleWaiters: Array<() => void> = [];

  function notifyIfIdle(): void {
    if (active === 0 && waiting.length === 0 && idleWaiters.length > 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function drain(): void {
    while (active < concurrency && waiting.length > 0) {
      const start = waiting.shift()!;
      start();
    }
    notifyIfIdle();
  }

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          active++;
          // Promise.resolve().then(task) also turns a synchronous throw into a rejection.
          // Free the slot before settling the caller's promise, so that
          // `running` is already correct when the caller's await continues.
          Promise.resolve()
            .then(task)
            .then(
              (value) => {
                active--;
                resolve(value);
                drain();
              },
              (error: unknown) => {
                active--;
                reject(error);
                drain();
              },
            );
        });
        drain();
      });
    },

    onIdle(): Promise<void> {
      if (active === 0 && waiting.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
      });
    },

    get running(): number {
      return active;
    },

    get pending(): number {
      return waiting.length;
    },
  };
}
