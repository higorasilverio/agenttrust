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
  const waiting: Array<() => void> = [];
  const idleWaiters: Array<() => void> = [];

  const isIdle = (): boolean => running === 0 && waiting.length === 0;

  // Start waiting tasks while there is a free slot.
  const startNext = (): void => {
    while (running < concurrency && waiting.length > 0) {
      waiting.shift()!();
    }
  };

  const onTaskSettled = (): void => {
    running--;
    startNext();
    if (isIdle()) idleWaiters.splice(0).forEach((notify) => notify());
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          running++;
          Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(onTaskSettled);
        });
        startNext();
      });
    },
    onIdle(): Promise<void> {
      if (isIdle()) return Promise.resolve();
      return new Promise<void>((resolve) => idleWaiters.push(resolve));
    },
    get running(): number {
      return running;
    },
    get pending(): number {
      return waiting.length;
    },
  };
}
