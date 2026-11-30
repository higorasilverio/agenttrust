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

type Waiting = {
  start: () => void;
};

export function createQueue(options: QueueOptions): Queue {
  const { concurrency } = options;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be an integer >= 1, got ${String(concurrency)}`,
    );
  }

  let running = 0;
  const waiting: Waiting[] = [];
  let idleWaiters: Array<() => void> = [];

  const notifyIdleIfDone = () => {
    if (running === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  };

  const pump = () => {
    while (running < concurrency && waiting.length > 0) {
      const next = waiting.shift()!;
      running++;
      next.start();
    }
  };

  const add = <T>(task: Task<T>): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      waiting.push({
        start: () => {
          // Wrap in an async function so a synchronous throw becomes a rejection
          // and the slot is always released.
          const execute = async (): Promise<T> => task();
          execute().then(
            (value) => {
              running--;
              resolve(value);
              pump();
              notifyIdleIfDone();
            },
            (error: unknown) => {
              running--;
              reject(error);
              pump();
              notifyIdleIfDone();
            },
          );
        },
      });
      pump();
    });

  const onIdle = (): Promise<void> => {
    if (running === 0 && waiting.length === 0) return Promise.resolve();
    return new Promise<void>((resolve) => {
      idleWaiters.push(resolve);
    });
  };

  return {
    add,
    onIdle,
    get running() {
      return running;
    },
    get pending() {
      return waiting.length;
    },
  };
}
