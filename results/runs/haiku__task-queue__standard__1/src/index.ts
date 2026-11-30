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
  const concurrency = options.concurrency;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be an integer >= 1, got ${String(concurrency)}`,
    );
  }

  let running = 0;
  const waiting: Waiting[] = [];
  let idleWaiters: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (running === 0 && waiting.length === 0 && idleWaiters.length > 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function drain(): void {
    while (running < concurrency && waiting.length > 0) {
      const next = waiting.shift();
      next?.start();
    }
  }

  function add<T>(task: Task<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const start = (): void => {
        running++;
        // The Promise executor turns a synchronous throw into a rejection.
        new Promise<T>((res) => res(task())).then(
          (value) => {
            running--;
            resolve(value);
            drain();
            notifyIdleIfDone();
          },
          (error: unknown) => {
            running--;
            reject(error);
            drain();
            notifyIdleIfDone();
          },
        );
      };
      waiting.push({ start });
      drain();
    });
  }

  function onIdle(): Promise<void> {
    if (running === 0 && waiting.length === 0) {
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
      return running;
    },
    get pending() {
      return waiting.length;
    },
  };
}
