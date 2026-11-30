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
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be an integer >= 1, got ${String(concurrency)}`,
    );
  }

  let active = 0;
  const waiting: Waiting[] = [];
  let idleWaiters: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (active === 0 && waiting.length === 0 && idleWaiters.length > 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function pump(): void {
    while (active < concurrency && waiting.length > 0) {
      const next = waiting.shift() as Waiting;
      active++;
      next.start();
    }
  }

  function finish(): void {
    active--;
    pump();
    notifyIdleIfDone();
  }

  function add<T>(task: Task<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      waiting.push({
        start: () => {
          let result: Promise<T>;
          try {
            result = Promise.resolve(task());
          } catch (error) {
            result = Promise.reject(error);
          }
          result.then(
            (value) => {
              resolve(value);
              finish();
            },
            (error: unknown) => {
              reject(error);
              finish();
            },
          );
        },
      });
      pump();
    });
  }

  function onIdle(): Promise<void> {
    if (active === 0 && waiting.length === 0) {
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      idleWaiters.push(resolve);
    });
  }

  return {
    add,
    onIdle,
    get running() {
      return active;
    },
    get pending() {
      return waiting.length;
    },
  };
}
