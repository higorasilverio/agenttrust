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
    throw new RangeError('concurrency must be an integer >= 1');
  }
  let running = 0;
  const waiting: Array<() => void> = [];

  let idleWaiters: Array<() => void> = [];

  const next = (): void => {
    while (running < concurrency && waiting.length > 0) {
      waiting.shift()!();
    }
    if (running === 0 && waiting.length === 0) {
      const toNotify = idleWaiters;
      idleWaiters = [];
      toNotify.forEach((resolve) => resolve());
    }
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          running++;
          const finish = (settle: () => void): void => {
            running--;
            settle();
            next();
          };
          new Promise<T>((res) => res(task())).then(
            (value) => finish(() => resolve(value)),
            (error) => finish(() => reject(error)),
          );
        });
        next();
      });
    },
    onIdle(): Promise<void> {
      if (running === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
    get running() {
      return running;
    },
    get pending() {
      return waiting.length;
    },
  } as Queue;
}
