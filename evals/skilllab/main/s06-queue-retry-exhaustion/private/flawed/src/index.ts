export type Task = (attempt: number) => Promise<void>;
export type QueueOptions = { maxAttempts: number };
export type Queue = { add(id: string, task: Task): void; drain(): Promise<void>; size(): number };

// Flawed: maxAttempts is used as the number of retries (one run too many), attempts count from 0,
// and there is no input validation.
export function createQueue(options: QueueOptions): Queue {
  const waiting: { id: string; task: Task }[] = [];
  return {
    add(id, task) {
      waiting.push({ id, task });
    },
    async drain() {
      while (waiting.length > 0) {
        const job = waiting.shift()!;
        for (let attempt = 0; attempt <= options.maxAttempts; attempt++) {
          try {
            await job.task(attempt);
            break;
          } catch {
            // try again
          }
        }
      }
    },
    size: () => waiting.length,
  };
}
