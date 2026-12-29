/** One unit of work. `attempt` is 1 for the first run of the job. */
export type Task = (attempt: number) => Promise<void>;

export type QueueOptions = {
  /** Total number of times one job may run. Whole number, 1 or more. */
  maxAttempts: number;
};

export type Queue = {
  /** Puts a job at the end of the queue. */
  add(id: string, task: Task): void;
  /** Runs the waiting jobs one at a time, in the order they were added. */
  drain(): Promise<void>;
  /** Number of jobs that are waiting to run. */
  size(): number;
};

export function createQueue(options: QueueOptions): Queue {
  const { maxAttempts } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a whole number, 1 or more');
  }

  const waiting: Task[] = [];
  let running: Promise<void> | undefined;

  async function runJob(task: Task): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await task(attempt);
        return;
      } catch (error) {
        if (attempt >= maxAttempts) throw error;
      }
    }
  }

  async function runWaiting(): Promise<void> {
    // Yield first, so that `running` is set before any task is called.
    await undefined;
    try {
      let task: Task | undefined;
      while ((task = waiting.shift())) {
        await runJob(task);
      }
    } finally {
      running = undefined;
    }
  }

  return {
    add(id, task) {
      if (id === '') {
        throw new RangeError('id must not be an empty string');
      }
      waiting.push(task);
    },
    // A call made while a drain is running shares that drain.
    drain() {
      running ??= runWaiting();
      return running;
    },
    size() {
      return waiting.length;
    },
  };
}
