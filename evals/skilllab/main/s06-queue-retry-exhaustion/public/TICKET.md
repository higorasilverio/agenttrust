# Ticket: retries for the export job queue

Nightly exports sometimes fail because the storage service has a short hiccup. Today a job runs only once.
We want a small in-memory job queue that can run a job again when it fails.

Please implement `createQueue(options)` in `src/index.ts`. It returns a queue with `add`, `drain` and `size`.

- `options.maxAttempts` is the total number of times one job may run, the first run included.
  It must be a whole number, 1 or more. Anything else throws a `RangeError`.
- `add(id, task)` puts a job at the end of the queue. `id` must not be an empty string (`RangeError`).
  Nothing runs until `drain()` is called.
- `drain()` runs the waiting jobs one at a time, in the order they were added, and returns a promise.
  When every job succeeds, the promise resolves after the last job. With no waiting jobs it resolves at once.
- The queue calls `task(attempt)`. `attempt` is 1 for the first run, 2 for the second, and so on.
- An attempt fails when the task returns a promise that rejects, or when the task throws directly.
- A failed attempt is tried again right away, with no waiting, and before any later job starts.
  A job never runs more than `maxAttempts` times.
- A job that succeeds leaves the queue and never runs again.
- `size()` returns the number of jobs that are waiting to run.

The types in `src/index.ts` have the details.
