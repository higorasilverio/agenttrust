export type Task = (attempt: number) => Promise<void>;

export type QueueOptions = { maxAttempts: number };

export type Queue = {
  add(id: string, task: Task): void;
  drain(): Promise<void>;
  size(): number;
};

type Job = { id: string; task: Task };

export function createQueue(options: QueueOptions): Queue {
  const { maxAttempts } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts must be a whole number, 1 or more');
  const waiting: Job[] = [];

  return {
    add(id, task) {
      if (typeof id !== 'string' || id === '') throw new RangeError('id must not be empty');
      waiting.push({ id, task });
    },
    async drain() {
      while (waiting.length > 0) {
        // The job leaves the queue before it runs: after its last failed attempt nothing keeps it.
        const job = waiting.shift()!;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            await job.task(attempt);
            break;
          } catch (error) {
            if (attempt === maxAttempts) throw error;
          }
        }
      }
    },
    size: () => waiting.length,
  };
}
