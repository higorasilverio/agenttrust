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

type Stored<T> = { value: T; loadedAt: number };

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const { ttlMs, now = Date.now } = options ?? ({} as CacheOptions);

  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new RangeError(`ttlMs must be a finite number >= 0, got ${String(ttlMs)}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function returning milliseconds');
  }

  // Values that are loaded and still stored (possibly expired; checked on get).
  const values = new Map<string, Stored<T>>();
  // Loads currently in progress, one per key. Shared by concurrent callers.
  const inflight = new Map<string, Promise<T>>();

  function startLoad(key: string): Promise<T> {
    // The async wrapper turns a synchronous throw from the loader into a rejection.
    const load = (async () => loader(key))();
    inflight.set(key, load);

    // Only the load that is still the current one may store its result.
    // An invalidate() in the meantime removes it from `inflight`, so a stale
    // result is never stored. Failures are not stored either.
    load.then(
      (value) => {
        if (inflight.get(key) === load) {
          inflight.delete(key);
          values.set(key, { value, loadedAt: now() });
        }
      },
      () => {
        if (inflight.get(key) === load) {
          inflight.delete(key);
        }
      },
    );

    return load;
  }

  return {
    async get(key: string): Promise<T> {
      const stored = values.get(key);
      if (stored !== undefined) {
        // Fresh while the age is strictly less than ttlMs.
        if (now() - stored.loadedAt < ttlMs) {
          return stored.value;
        }
        values.delete(key);
      }

      const pending = inflight.get(key);
      if (pending !== undefined) {
        return pending;
      }

      return startLoad(key);
    },

    invalidate(key: string): void {
      values.delete(key);
      // Forget any load in progress, so a get() after this call never joins it
      // and its result is never stored.
      inflight.delete(key);
    },
  };
}
