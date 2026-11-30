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
  if (
    typeof concurrency !== 'number' ||
    Number.isNaN(concurrency) ||
    concurrency < 1 ||
    (!Number.isInteger(concurrency) && concurrency !== Infinity)
  ) {
    throw new RangeError('concurrency must be a positive integer');
  }

  let running = 0;
  const waiting: Array<() => void> = [];
  let idleWaiters: Array<() => void> = [];

  const notifyIdle = () => {
    if (running === 0 && waiting.length === 0) {
      const w = idleWaiters;
      idleWaiters = [];
      w.forEach((r) => r());
    }
  };

  const next = () => {
    while (running < concurrency && waiting.length > 0) {
      waiting.shift()!();
    }
    notifyIdle();
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        const start = () => {
          running++;
          let p: Promise<T>;
          try {
            p = Promise.resolve(task());
          } catch (e) {
            p = Promise.reject(e);
          }
          p.then(resolve, reject).finally(() => {
            running--;
            next();
          });
        };
        waiting.push(start);
        next();
      });
    },
    onIdle() {
      if (running === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((r) => idleWaiters.push(r));
    },
    get running() {
      return running;
    },
    get pending() {
      return waiting.length;
    },
  };
}
