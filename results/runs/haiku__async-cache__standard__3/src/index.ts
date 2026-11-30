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

type Stored<T> = {
  value: T;
  /** A value is fresh while now() < expiresAt. */
  expiresAt: number;
};

type Load<T> = {
  promise: Promise<T>;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError(`ttlMs must be a finite number greater than 0, got ${String(ttlMs)}`);
  }
  const now = options.now ?? Date.now;

  // Fresh values, by key.
  const stored = new Map<string, Stored<T>>();
  // Loads in progress, by key. A load is only allowed to store its result
  // while it is still the current in-flight load for its key.
  const inflight = new Map<string, Load<T>>();

  function startLoad(key: string): Load<T> {
    let raw: Promise<T>;
    try {
      raw = Promise.resolve(loader(key));
    } catch (err) {
      raw = Promise.reject(err);
    }

    const load: Load<T> = { promise: raw };
    inflight.set(key, load);

    // Handle both outcomes here so the internal chain never leaves an
    // unhandled rejection. Callers still receive `load.promise` itself.
    raw.then(
      (value) => {
        if (inflight.get(key) === load) {
          inflight.delete(key);
          stored.set(key, { value, expiresAt: now() + ttlMs });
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
    get(key: string): Promise<T> {
      const entry = stored.get(key);
      if (entry !== undefined) {
        if (now() < entry.expiresAt) {
          return Promise.resolve(entry.value);
        }
        // Expired: never return it again, even if the reload fails.
        stored.delete(key);
      }

      const current = inflight.get(key);
      if (current !== undefined) {
        return current.promise;
      }

      return startLoad(key).promise;
    },

    invalidate(key: string): void {
      stored.delete(key);
      // Detach any running load: its result must not be stored.
      inflight.delete(key);
    },
  };
}
