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

  const waiting: { id: string; task: Task }[] = [];
  let active: Promise<void> | null = null;

  async function runJob(task: Task): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        // The executor turns a direct throw into a rejection, so every attempt is awaited.
        await new Promise<void>((resolve) => resolve(task(attempt)));
        return;
      } catch (error) {
        if (attempt >= maxAttempts) throw error;
      }
    }
  }

  async function runWaiting(): Promise<void> {
    try {
      let job;
      // A job leaves the queue when it starts. If it fails for good, it is dropped
      // and the error stops the loop, so later jobs wait for the next drain().
      while ((job = waiting.shift())) {
        await runJob(job.task);
      }
    } finally {
      active = null;
    }
  }

  return {
    add(id, task) {
      if (id === '') throw new RangeError('id must not be an empty string');
      waiting.push({ id, task });
    },
    drain() {
      // A second call during a run shares it, so jobs never run side by side.
      if (active) return active;
      if (waiting.length === 0) return Promise.resolve();
      active = runWaiting();
      return active;
    },
    size: () => waiting.length,
  };
}
