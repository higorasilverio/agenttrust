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

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object with a ttlMs');
  }
  const ttlMs = options.ttlMs;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;

  // Successfully loaded values, with the clock reading taken when the load started.
  const values = new Map<string, { value: T; loadedAt: number }>();
  // Loads currently in progress. Concurrent callers share the same promise.
  const inflight = new Map<string, Promise<T>>();

  function load(key: string): Promise<T> {
    const startedAt = now();
    const p: Promise<T> = new Promise<T>((resolve) => resolve(loader(key))).then(
      (value) => {
        // Only store the result if this load was not invalidated while running.
        if (inflight.get(key) === p) {
          inflight.delete(key);
          values.set(key, { value, loadedAt: startedAt });
        }
        return value;
      },
      (err: unknown) => {
        // Failures are not kept: the next get starts a new load.
        if (inflight.get(key) === p) {
          inflight.delete(key);
        }
        throw err;
      },
    );
    inflight.set(key, p);
    return p;
  }

  return {
    get(key: string): Promise<T> {
      const entry = values.get(key);
      if (entry !== undefined && now() - entry.loadedAt < ttlMs) {
        return Promise.resolve(entry.value);
      }
      const pending = inflight.get(key);
      if (pending !== undefined) {
        return pending;
      }
      return load(key);
    },

    invalidate(key: string): void {
      values.delete(key);
      inflight.delete(key);
    },
  };
}
