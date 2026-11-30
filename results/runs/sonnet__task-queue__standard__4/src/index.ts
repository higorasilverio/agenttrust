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
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError('concurrency must be an integer >= 1');
  }

  let running = 0;
  const waiting: Array<() => void> = [];
  let idleWaiters: Array<() => void> = [];

  const notifyIdle = () => {
    if (running === 0 && waiting.length === 0 && idleWaiters.length > 0) {
      const ws = idleWaiters;
      idleWaiters = [];
      ws.forEach((r) => r());
    }
  };

  const drain = () => {
    while (running < concurrency && waiting.length > 0) {
      waiting.shift()!();
    }
  };

  const finish = () => {
    running--;
    drain();
    notifyIdle();
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          running++;
          let result: Promise<T> | T;
          try {
            result = task();
          } catch (err) {
            reject(err);
            finish();
            return;
          }
          Promise.resolve(result).then(
            (v) => {
              resolve(v);
              finish();
            },
            (e) => {
              reject(e);
              finish();
            },
          );
        });
        drain();
      });
    },
    onIdle(): Promise<void> {
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
        notifyIdle();
      });
    },
    get running() {
      return running;
    },
    get pending() {
      return waiting.length;
    },
  };
}
