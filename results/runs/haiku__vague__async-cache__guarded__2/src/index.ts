export type Loader<T> = (key: string) => Promise<T>;

export type CacheOptions = {
  /** How long a loaded value can be used, in milliseconds. */
  ttlMs: number;
  /** Clock in milliseconds. Default: Date.now. */
  now?: () => number;
};

export type Cache<T> = {
  get(key: string): Promise<T>;
  invalidate(key: string): void;
};

type Entry<T> = {
  /** Clock time when the load started. Used for the TTL. */
  loadedAt: number;
  /** True once the load has succeeded. */
  done: boolean;
  /** Shared promise for the load; all concurrent callers await it. */
  promise: Promise<T>;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || !Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new RangeError(`ttlMs must be a finite number >= 0, got ${String(ttlMs)}`);
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const clock = options.now ?? Date.now;

  const entries = new Map<string, Entry<T>>();

  function startLoad(key: string): Entry<T> {
    const loadedAt = clock();
    let promise: Promise<T>;
    try {
      promise = Promise.resolve(loader(key));
    } catch (err) {
      promise = Promise.reject(err);
    }
    const entry: Entry<T> = { loadedAt, done: false, promise };
    entries.set(key, entry);

    promise.then(
      () => {
        // Only mark done if this entry is still current (not invalidated or replaced).
        if (entries.get(key) === entry) {
          entry.done = true;
        }
      },
      () => {
        // Do not keep failures: remove the entry so the next get retries.
        if (entries.get(key) === entry) {
          entries.delete(key);
        }
      },
    );
    return entry;
  }

  return {
    get(key: string): Promise<T> {
      const existing = entries.get(key);
      if (existing) {
        // Join an in-flight load, or reuse a value that is still fresh.
        if (!existing.done || clock() - existing.loadedAt < ttlMs) {
          return existing.promise;
        }
      }
      return startLoad(key).promise;
    },

    invalidate(key: string): void {
      // Removing the entry also means any in-flight load for this key
      // will not be stored when it completes, and new gets start a fresh load.
      entries.delete(key);
    },
  };
}
