export type Task = (attempt: number) => Promise<void>;

export type QueueOptions = { maxAttempts: number };

export type DeadLetter = { id: string; attempts: number; error: unknown };

export type Queue = {
  add(id: string, task: Task): void;
  drain(): Promise<void>;
  size(): number;
  /** Jobs that used all their attempts, oldest first. */
  deadLetters(): DeadLetter[];
};

type Job = { id: string; task: Task };

export function createQueue(options: QueueOptions): Queue {
  const { maxAttempts } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts must be a whole number, 1 or more');
  const waiting: Job[] = [];
  const dead: DeadLetter[] = [];

  return {
    add(id, task) {
      if (typeof id !== 'string' || id === '') throw new RangeError('id must not be empty');
      waiting.push({ id, task });
    },
    async drain() {
      while (waiting.length > 0) {
        const job = waiting.shift()!;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            await job.task(attempt);
            break;
          } catch (error) {
            if (attempt === maxAttempts) dead.push({ id: job.id, attempts: attempt, error });
          }
        }
      }
    },
    size: () => waiting.length,
    deadLetters: () => dead.map((entry) => ({ ...entry })),
  };
}
