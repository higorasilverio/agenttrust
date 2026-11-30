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

type Entry<T> = { value: T; loadedAt: number };

function validateOptions(options: unknown): asserts options is CacheOptions {
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object with a ttlMs number');
  }
  const { ttlMs, now } = options as Partial<CacheOptions>;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError(`ttlMs must be a number >= 0, got ${String(ttlMs)}`);
  }
  if (now !== undefined && typeof now !== 'function') {
    throw new RangeError('now must be a function when provided');
  }
}

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  validateOptions(options);
  const ttlMs = options.ttlMs;
  const now = options.now ?? Date.now;

  // Loaded values that are still within their TTL.
  const values = new Map<string, Entry<T>>();
  // Loads in progress; concurrent gets for the same key share one promise.
  const pending = new Map<string, Promise<T>>();

  function get(key: string): Promise<T> {
    const entry = values.get(key);
    if (entry) {
      if (now() - entry.loadedAt < ttlMs) {
        return Promise.resolve(entry.value);
      }
      values.delete(key);
    }

    const inFlight = pending.get(key);
    if (inFlight) {
      return inFlight;
    }

    // Wrapping in a Promise turns a synchronous throw from the loader into a rejection.
    const promise: Promise<T> = new Promise<T>((resolve) => resolve(loader(key))).then(
      (value) => {
        // Only store the value if this load is still the current one.
        // An invalidate() during the load removes it from `pending`, so the
        // result is returned to its callers but never cached.
        if (pending.get(key) === promise) {
          pending.delete(key);
          values.set(key, { value, loadedAt: now() });
        }
        return value;
      },
      (error: unknown) => {
        // Failures are not cached: drop the pending load so the next get retries.
        if (pending.get(key) === promise) {
          pending.delete(key);
        }
        throw error;
      },
    );

    pending.set(key, promise);
    return promise;
  }

  function invalidate(key: string): void {
    values.delete(key);
    pending.delete(key);
  }

  return { get, invalidate };
}
