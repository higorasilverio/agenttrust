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
  let draining: Promise<void> | undefined;

  // Rejects with the error of the last attempt once all attempts have failed.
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

  // A job is removed before it runs, so an exhausted job is dropped and
  // the jobs after it stay queued for the next drain() call.
  async function runWaiting(): Promise<void> {
    try {
      let job;
      while ((job = waiting.shift())) {
        await runJob(job.task);
      }
    } finally {
      draining = undefined;
    }
  }

  return {
    add(id, task) {
      if (id === '') throw new RangeError('id must not be an empty string');
      waiting.push({ id, task });
    },
    drain() {
      // Calls made during a run share it, so two jobs never run at once.
      // The run starts in a microtask so `draining` is set before any task runs.
      draining ??= Promise.resolve().then(runWaiting);
      return draining;
    },
    size: () => waiting.length,
  };
}
