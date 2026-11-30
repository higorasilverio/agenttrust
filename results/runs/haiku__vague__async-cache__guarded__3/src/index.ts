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
type Pending<T> = { promise: Promise<T> };

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof loader !== 'function') {
    throw new RangeError('loader must be a function');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const { ttlMs, now = Date.now } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a non-negative number');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const values = new Map<string, Stored<T>>();
  // One in-flight load per key. Identity of the object is used as a generation
  // token: invalidate() removes it, so a load started before invalidate() can
  // neither be stored nor be shared by later get() calls.
  const pending = new Map<string, Pending<T>>();

  function load(key: string): Promise<T> {
    const entry: Pending<T> = { promise: undefined as unknown as Promise<T> };
    const startedAt = now();
    entry.promise = Promise.resolve()
      .then(() => loader(key))
      .then(
        (value) => {
          if (pending.get(key) === entry) {
            pending.delete(key);
            values.set(key, { value, loadedAt: startedAt });
          }
          return value;
        },
        (error: unknown) => {
          if (pending.get(key) === entry) {
            pending.delete(key);
          }
          throw error;
        },
      );
    pending.set(key, entry);
    return entry.promise;
  }

  return {
    get(key: string): Promise<T> {
      const stored = values.get(key);
      if (stored !== undefined) {
        if (now() - stored.loadedAt < ttlMs) {
          return Promise.resolve(stored.value);
        }
        values.delete(key);
      }
      const inFlight = pending.get(key);
      if (inFlight !== undefined) {
        return inFlight.promise;
      }
      return load(key);
    },
    invalidate(key: string): void {
      values.delete(key);
      pending.delete(key);
    },
  };
}
