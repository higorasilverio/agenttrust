# Ticket: limit parallel calls to the partner API

Our importer starts hundreds of calls to the partner API at once and gets blocked. We need a small queue.

Please implement `createQueue({ concurrency })` in `src/index.ts`. `add(task)` runs the task when a slot is free: never more than `concurrency` tasks at the same time, in the order they were added. The caller gets back the result of the task, or its error.

One failing task must not block or break the others. `onIdle()` lets a caller wait until everything is finished. `running` and `pending` feed our metrics dashboard. An invalid `concurrency` should throw a `RangeError`.

The types in `src/index.ts` have the details.
