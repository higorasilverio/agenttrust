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
  const ttlMs = options?.ttlMs;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError('ttlMs must be a finite number greater than 0');
  }
  const now = options.now ?? Date.now;

  const values = new Map<string, { value: T; expiresAt: number }>();
  const inflight = new Map<string, Promise<T>>();

  function get(key: string): Promise<T> {
    const entry = values.get(key);
    if (entry) {
      if (now() < entry.expiresAt) return Promise.resolve(entry.value);
      values.delete(key);
    }
    const existing = inflight.get(key);
    if (existing) return existing;

    let started: Promise<T>;
    try {
      started = Promise.resolve(loader(key));
    } catch (err) {
      started = Promise.reject(err);
    }
    const promise: Promise<T> = started.then(
      (value) => {
        // Only the current load for this key may store; invalidated loads are stale.
        if (inflight.get(key) === promise) {
          inflight.delete(key);
          values.set(key, { value, expiresAt: now() + ttlMs });
        }
        return value;
      },
      (err) => {
        if (inflight.get(key) === promise) inflight.delete(key);
        throw err;
      },
    );
    inflight.set(key, promise);
    return promise;
  }

  function invalidate(key: string): void {
    values.delete(key);
    inflight.delete(key);
  }

  return { get, invalidate };
}
