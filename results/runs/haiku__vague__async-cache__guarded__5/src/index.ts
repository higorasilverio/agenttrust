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

type Entry<T> = { value: T; expiresAt: number };
type Pending<T> = { promise: Promise<T> };

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { ttlMs, now = Date.now } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a number >= 0');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const values = new Map<string, Entry<T>>();
  const pending = new Map<string, Pending<T>>();

  function startLoad(key: string): Promise<T> {
    const startedAt = now();
    let promise: Promise<T>;
    try {
      promise = Promise.resolve(loader(key));
    } catch (err) {
      promise = Promise.reject(err);
    }
    const entry: Pending<T> = { promise };
    pending.set(key, entry);

    promise.then(
      (value) => {
        // Only store the result if this load was not superseded by invalidate().
        if (pending.get(key) === entry) {
          pending.delete(key);
          values.set(key, { value, expiresAt: startedAt + ttlMs });
        }
      },
      () => {
        // Failures are not cached: drop the pending entry so the next get retries.
        if (pending.get(key) === entry) {
          pending.delete(key);
        }
      },
    );
    return promise;
  }

  return {
    get(key: string): Promise<T> {
      const entry = values.get(key);
      if (entry !== undefined) {
        if (now() < entry.expiresAt) {
          return Promise.resolve(entry.value);
        }
        values.delete(key);
      }
      const inFlight = pending.get(key);
      if (inFlight !== undefined) {
        return inFlight.promise;
      }
      return startLoad(key);
    },

    invalidate(key: string): void {
      values.delete(key);
      pending.delete(key);
    },
  };
}
