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

type Entry = {
  start: () => Promise<void>;
};

export function createQueue(options: QueueOptions): Queue {
  const concurrency = options?.concurrency;
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  const waiting: Entry[] = [];
  let running = 0;
  let idleResolvers: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (running === 0 && waiting.length === 0) {
      const resolvers = idleResolvers;
      idleResolvers = [];
      for (const resolve of resolvers) resolve();
    }
  }

  function drain(): void {
    while (running < concurrency && waiting.length > 0) {
      const entry = waiting.shift()!;
      running++;
      void entry.start().finally(() => {
        running--;
        drain();
        notifyIdleIfDone();
      });
    }
  }

  return {
    add<T>(task: Task<T>): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        waiting.push({
          start: () =>
            // Wrapping in `new Promise` also turns synchronous throws into rejections.
            new Promise<T>((r) => r(task())).then(resolve, reject),
        });
        drain();
      });
    },

    onIdle(): Promise<void> {
      if (running === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        idleResolvers.push(resolve);
      });
    },

    get running(): number {
      return running;
    },

    get pending(): number {
      return waiting.length;
    },
  };
}
