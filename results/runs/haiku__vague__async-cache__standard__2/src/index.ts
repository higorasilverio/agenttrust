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
  /** Shared in-flight or settled load for this key. */
  promise: Promise<T>;
  /** Set once the load succeeds; the value is usable while now() < expiresAt. */
  expiresAt: number;
  /** False while the load is still running. */
  settled: boolean;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { ttlMs, now = Date.now } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError(`ttlMs must be a non-negative number, got ${String(ttlMs)}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const entries = new Map<string, Entry<T>>();

  function startLoad(key: string): Entry<T> {
    let raw: Promise<T>;
    try {
      raw = Promise.resolve(loader(key));
    } catch (err) {
      raw = Promise.reject(err);
    }

    const entry: Entry<T> = {
      promise: raw,
      expiresAt: 0,
      settled: false,
    };
    entries.set(key, entry);

    raw.then(
      () => {
        // Only record the result if this load is still the current one.
        // If invalidate() or a newer load replaced it, drop this result.
        if (entries.get(key) === entry) {
          entry.settled = true;
          entry.expiresAt = now() + ttlMs;
        }
      },
      () => {
        // Do not keep failures: the next get() retries.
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
        if (!existing.settled) {
          // Coalesce with the in-flight load.
          return existing.promise;
        }
        if (now() < existing.expiresAt) {
          return existing.promise;
        }
        // Expired: fall through and reload.
      }
      return startLoad(key).promise;
    },

    invalidate(key: string): void {
      // Removing the entry means any in-flight load can no longer be stored,
      // and the next get() starts a fresh load.
      entries.delete(key);
    },
  };
}
