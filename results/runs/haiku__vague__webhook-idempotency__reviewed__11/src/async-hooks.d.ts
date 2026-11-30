// Minimal ambient typing for the one Node.js API used by src/index.ts.
// Replace with `@types/node` if the project adds it as a dev dependency.
declare module 'node:async_hooks' {
  export class AsyncLocalStorage<T> {
    getStore(): T | undefined;
    run<R>(store: T, callback: () => R): R;
  }
}
