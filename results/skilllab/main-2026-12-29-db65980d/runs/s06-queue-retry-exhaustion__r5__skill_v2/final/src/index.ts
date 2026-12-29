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
  /** Jobs that failed on every attempt, oldest first. Reading does not clear the list. */
  deadLetters(): DeadLetter[];
};

/** A job that failed on every attempt. */
export type DeadLetter = {
  id: string;
  /** Number of attempts that were made. */
  attempts: number;
  /** What the last attempt failed with. */
  error: unknown;
};

export function createQueue(options: QueueOptions): Queue {
  const { maxAttempts } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a whole number, 1 or more');
  }

  const waiting: { id: string; task: Task }[] = [];
  const dead: DeadLetter[] = [];
  let active: Promise<void> | undefined;

  async function runJob(id: string, task: Task): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        // The async wrapper turns a direct throw into a rejection.
        await (async () => task(attempt))();
        return;
      } catch (error) {
        if (attempt === maxAttempts) {
          dead.push({ id, attempts: attempt, error });
          return;
        }
      }
    }
  }

  async function run(): Promise<void> {
    for (let job = waiting.shift(); job; job = waiting.shift()) {
      await runJob(job.id, job.task);
    }
    active = undefined;
  }

  return {
    add(id, task) {
      if (id === '') throw new RangeError('id must not be empty');
      waiting.push({ id, task });
    },
    drain() {
      // A call made during a run joins it, so that jobs never overlap.
      if (active) return active;
      if (waiting.length === 0) return Promise.resolve();
      active = run();
      return active;
    },
    size: () => waiting.length,
    deadLetters: () => dead.map((entry) => ({ ...entry })),
  };
}
