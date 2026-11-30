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
  task: Task<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason: unknown) => void;
};

export function createQueue(options: QueueOptions): Queue {
  const concurrency = options.concurrency;
  if (!Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be an integer >= 1, got ${String(concurrency)}`,
    );
  }

  const waiting: Waiting[] = [];
  let running = 0;
  let idleWaiters: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (running === 0 && waiting.length === 0 && idleWaiters.length > 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function start(item: Waiting): void {
    running++;
    let outcome: Promise<unknown>;
    try {
      outcome = Promise.resolve(item.task());
    } catch (error) {
      // Synchronous throw: a failed task, not an exception from add().
      outcome = Promise.reject(error);
    }
    outcome.then(
      (value) => {
        finish();
        item.resolve(value);
      },
      (error: unknown) => {
        finish();
        item.reject(error);
      },
    );
  }

  function finish(): void {
    running--;
    pump();
    notifyIdleIfDone();
  }

  function pump(): void {
    while (running < concurrency && waiting.length > 0) {
      const next = waiting.shift()!;
      start(next);
    }
  }

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push({
          task: task as Task<unknown>,
          resolve: resolve as (value: unknown) => void,
          reject,
        });
        pump();
      });
    },

    onIdle(): Promise<void> {
      if (running === 0 && waiting.length === 0) {
        return Promise.resolve();
      }
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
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
