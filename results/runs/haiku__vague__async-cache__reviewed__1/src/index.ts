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
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const { ttlMs, now = Date.now } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a number >= 0');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  type Entry = { value: T; storedAt: number };

  // Loaded values that are still within their TTL.
  const values = new Map<string, Entry>();
  // Loads currently in progress. Concurrent get() calls share the same promise.
  const inflight = new Map<string, Promise<T>>();

  function get(key: string): Promise<T> {
    const hit = values.get(key);
    if (hit !== undefined) {
      if (now() - hit.storedAt < ttlMs) {
        return Promise.resolve(hit.value);
      }
      values.delete(key);
    }

    const pending = inflight.get(key);
    if (pending !== undefined) {
      return pending;
    }

    const promise: Promise<T> = new Promise<T>((resolve) => resolve(loader(key))).then(
      (value) => {
        // Only store the result if this load was not superseded by invalidate().
        if (inflight.get(key) === promise) {
          inflight.delete(key);
          values.set(key, { value, storedAt: now() });
        }
        return value;
      },
      (error: unknown) => {
        // Failures are not kept: the next get() starts a new load.
        if (inflight.get(key) === promise) {
          inflight.delete(key);
        }
        throw error;
      },
    );
    inflight.set(key, promise);
    return promise;
  }

  function invalidate(key: string): void {
    values.delete(key);
    // Dropping the in-flight entry means a load that started before the change
    // will not be stored, and later get() calls will not join it.
    inflight.delete(key);
  }

  return { get, invalidate };
}
