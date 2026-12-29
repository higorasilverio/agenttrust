/** One unit of work. `attempt` is 1 for the first run of the job. */
export type Task = (attempt: number) => Promise<void>;

export type QueueOptions = {
  /** Total number of times one job may run. Whole number, 1 or more. */
  maxAttempts: number;
};

/** A job that failed on every attempt. */
export type DeadLetter = {
  id: string;
  /** How many attempts were made. */
  attempts: number;
  /** What the last attempt failed with. */
  error: unknown;
};

export type Queue = {
  /** Puts a job at the end of the queue. */
  add(id: string, task: Task): void;
  /** Runs the waiting jobs one at a time, in the order they were added. */
  drain(): Promise<void>;
  /** Number of jobs that are waiting to run. */
  size(): number;
  /** Jobs that failed on every attempt, oldest first. Reading does not clear the list. */
  deadLetters(): DeadLetter[];
};

export function createQueue(options: QueueOptions): Queue {
  const { maxAttempts } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a whole number, 1 or more');
  }

  const waiting: { id: string; task: Task }[] = [];
  const dead: DeadLetter[] = [];
  let running: Promise<void> | undefined;

  async function runJob(id: string, task: Task): Promise<void> {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        await task(attempt);
        return;
      } catch (error) {
        if (attempt === maxAttempts) dead.push({ id, attempts: attempt, error });
      }
    }
  }

  async function run(): Promise<void> {
    for (let job = waiting.shift(); job; job = waiting.shift()) {
      await runJob(job.id, job.task);
    }
    // Cleared here, not in a later callback, so the next drain() starts a new run.
    running = undefined;
  }

  return {
    add(id, task) {
      if (id === '') throw new RangeError('id must not be empty');
      waiting.push({ id, task });
    },
    drain() {
      // Calls made during a run share it, so only one job runs at a time.
      running ??= Promise.resolve().then(run);
      return running;
    },
    size: () => waiting.length,
    deadLetters: () => dead.map((entry) => ({ ...entry })),
  };
}
