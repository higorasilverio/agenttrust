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
  promise: Promise<T>;
  /** False while the load is in flight. */
  settled: boolean;
  /** Time after which a settled value is too old. Set when the load succeeds. */
  expiresAt: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function when provided');
  }
  const now = options.now ?? Date.now;

  const entries = new Map<string, Entry<T>>();

  function startLoad(key: string): Entry<T> {
    let promise: Promise<T>;
    try {
      promise = Promise.resolve(loader(key));
    } catch (err) {
      promise = Promise.reject(err);
    }

    const entry: Entry<T> = { promise, settled: false, expiresAt: Infinity };

    // Internal handlers only update state; callers still receive `promise` directly.
    promise.then(
      () => {
        // Ignore if this load was invalidated or replaced while in flight.
        if (entries.get(key) === entry) {
          entry.settled = true;
          entry.expiresAt = now() + ttlMs;
        }
      },
      () => {
        // Failures are not kept: the next get tries again.
        if (entries.get(key) === entry) {
          entries.delete(key);
        }
      },
    );

    entries.set(key, entry);
    return entry;
  }

  return {
    get(key: string): Promise<T> {
      const existing = entries.get(key);
      if (existing) {
        // In-flight loads are shared; settled values are reused until they expire.
        if (!existing.settled || now() < existing.expiresAt) {
          return existing.promise;
        }
        entries.delete(key);
      }
      return startLoad(key).promise;
    },

    invalidate(key: string): void {
      // Dropping the entry means later gets never join a load started before the change.
      entries.delete(key);
    },
  };
}
