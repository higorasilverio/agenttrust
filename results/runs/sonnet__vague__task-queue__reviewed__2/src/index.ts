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
    throw new RangeError('concurrency must be an integer >= 1');
  }

  let running = 0;
  const waiting: Array<() => void> = [];
  let idleWaiters: Array<() => void> = [];

  const checkIdle = () => {
    if (running === 0 && waiting.length === 0) {
      const w = idleWaiters;
      idleWaiters = [];
      w.forEach((r) => r());
    }
  };

  const drain = () => {
    while (running < concurrency && waiting.length > 0) {
      waiting.shift()!();
    }
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          running++;
          let result: Promise<T>;
          try {
            result = Promise.resolve(task());
          } catch (e) {
            result = Promise.reject(e);
          }
          const release = () => {
            running--;
            drain();
          };
          // Settle the caller first, then notify idle waiters, so results
          // are settled by the time onIdle() resolves.
          result.then(
            (v) => {
              release();
              resolve(v);
              checkIdle();
            },
            (e) => {
              release();
              reject(e);
              checkIdle();
            },
          );
        });
        drain();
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
