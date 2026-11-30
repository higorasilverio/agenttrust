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

type Job = {
  run: () => void;
};

export function createQueue(options: QueueOptions): Queue {
  const { concurrency } = options ?? ({} as QueueOptions);
  if (typeof concurrency !== 'number' || !Number.isInteger(concurrency) || concurrency < 1) {
    throw new RangeError(
      `concurrency must be a positive integer, got ${String(concurrency)}`,
    );
  }

  const waiting: Job[] = [];
  let active = 0;
  let idleWaiters: Array<() => void> = [];

  function notifyIdleIfDone(): void {
    if (active === 0 && waiting.length === 0) {
      const waiters = idleWaiters;
      idleWaiters = [];
      for (const resolve of waiters) resolve();
    }
  }

  function drain(): void {
    while (active < concurrency && waiting.length > 0) {
      const job = waiting.shift() as Job;
      active++;
      job.run();
    }
  }

  function add<T>(task: Task<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      waiting.push({
        run: () => {
          // Promise.resolve().then() turns sync throws into rejections too.
          Promise.resolve()
            .then(task)
            .then(resolve, reject)
            .finally(() => {
              active--;
              drain();
              notifyIdleIfDone();
            });
        },
      });
      drain();
    });
  }

  return {
    add,
    onIdle(): Promise<void> {
      if (active === 0 && waiting.length === 0) return Promise.resolve();
      return new Promise<void>((resolve) => {
        idleWaiters.push(resolve);
      });
    },
    get running(): number {
      return active;
    },
    get pending(): number {
      return waiting.length;
    },
  };
}
