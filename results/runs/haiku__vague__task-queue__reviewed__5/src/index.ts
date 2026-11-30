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

type Job = () => Promise<void>;

export function createQueue(options: QueueOptions): Queue {
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  // FIFO of jobs waiting for a free slot.
  const waiting: Job[] = [];
  let runningCount = 0;
  let idleWaiters: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (runningCount === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function pump(): void {
    while (runningCount < concurrency && waiting.length > 0) {
      const job = waiting.shift()!;
      runningCount++;
      // job never rejects; errors are routed to the caller's promise.
      void job();
    }
  }

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push(async () => {
          let ok = true;
          let value: unknown;
          try {
            // Calling inside an async fn also turns synchronous throws into rejections.
            value = await (async () => task())();
          } catch (err) {
            ok = false;
            value = err;
          }
          // Release the slot before settling the caller, so that once the
          // caller's promise settles, running no longer counts this task.
          runningCount--;
          pump();
          notifyIdleIfDone();
          if (ok) resolve(value as T);
          else reject(value);
        });
        pump();
      });
    },

    onIdle(): Promise<void> {
      if (runningCount === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
      });
    },

    get running(): number {
      return runningCount;
    },

    get pending(): number {
      return waiting.length;
    },
  };
}
