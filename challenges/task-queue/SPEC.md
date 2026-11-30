# Task queue with a concurrency limit

We start too many calls to an external API at the same time. We need a small queue that runs async tasks with a limit.

Implement `createQueue(options)` in `src/index.ts`.

## Rules

1. At most `concurrency` tasks run at the same time.
2. Tasks start in the order they were added. A waiting task starts as soon as a slot is free; it does not wait for the other running tasks.
3. `add(task)` returns a promise. It resolves with the value of the task, or rejects with the error of the task (the same error object).
4. A task can return a value or a promise. A task can also throw synchronously: that is a failed task. `add` never throws because of the task; it returns a promise that rejects.
5. A failed task frees its slot like any other task. The queue keeps working.
6. `running` is the number of tasks that started and did not finish. `pending` is the number of tasks that wait for a slot.
7. `onIdle()` returns a promise that resolves when no task is running and no task is waiting.
   - It resolves also when the queue is already idle.
   - It resolves, and never rejects, when tasks failed.
   - A task can add more tasks while it runs. `onIdle()` waits for those too.
   - Every caller of `onIdle()` gets a promise that resolves.
8. `concurrency` must be an integer, 1 or more. If not, `createQueue` throws a `RangeError`.
9. Each queue returned by `createQueue` has its own state.
