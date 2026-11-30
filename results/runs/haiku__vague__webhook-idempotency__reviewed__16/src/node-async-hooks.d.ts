// Minimal type declaration for the one Node API used in index.ts (AsyncLocalStorage),
// so the project typechecks without depending on @types/node.
declare module 'node:async_hooks' {
  export class AsyncLocalStorage<T> {
    getStore(): T | undefined;
    run<R>(store: T, callback: () => R): R;
  }
}
