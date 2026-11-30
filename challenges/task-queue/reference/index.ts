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
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new RangeError('concurrency must be an integer, 1 or more');

  const waiting: Array<() => void> = [];
  let idleWaiters: Array<() => void> = [];
  let running = 0;

  const next = () => {
    while (running < concurrency && waiting.length > 0) waiting.shift()!();
    if (running === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          running++;
          let outcome: Promise<T>;
          try {
            outcome = Promise.resolve(task());
          } catch (error) {
            outcome = Promise.reject(error);
          }
          const done = (settle: () => void) => {
            running--;
            settle();
            next();
          };
          outcome.then(
            (value) => done(() => resolve(value)),
            (error) => done(() => reject(error)),
          );
        });
        next();
      });
    },
    onIdle() {
      if (running === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
    get running() {
      return running;
    },
    get pending() {
      return waiting.length;
    },
  };
}
