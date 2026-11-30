// Plausible but wrong: the slot is only freed when a task succeeds,
// and onIdle waits with Promise.all, so it rejects when a task fails.
export type Task<T> = () => Promise<T> | T;

export type QueueOptions = {
  concurrency: number;
};

export type Queue = {
  add<T>(task: Task<T>): Promise<T>;
  onIdle(): Promise<void>;
  readonly running: number;
  readonly pending: number;
};

export function createQueue(options: QueueOptions): Queue {
  const { concurrency } = options;
  const waiting: Array<() => void> = [];
  const all: Promise<unknown>[] = [];
  let running = 0;

  const next = () => {
    while (running < concurrency && waiting.length > 0) waiting.shift()!();
  };

  return {
    add<T>(task: Task<T>): Promise<T> {
      const promise = new Promise<T>((resolve, reject) => {
        waiting.push(() => {
          running++;
          Promise.resolve(task()).then((value) => {
            running--;
            resolve(value);
            next();
          }, reject);
        });
        next();
      });
      all.push(promise);
      return promise;
    },
    async onIdle() {
      await Promise.all(all);
    },
    get running() {
      return running;
    },
    get pending() {
      return waiting.length;
    },
  };
}
