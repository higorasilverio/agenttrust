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
    const running = inflight.get(key);
    if (running) return running;

    let promise: Promise<T>;
    try {
      promise = Promise.resolve(loader(key));
    } catch (err) {
      promise = Promise.reject(err);
    }
    const load: Promise<T> = promise.then(
      (value) => {
        // Only store if this load was not invalidated meanwhile.
        if (inflight.get(key) === load) {
          inflight.delete(key);
          values.set(key, { value, expiresAt: now() + ttlMs });
        }
        return value;
      },
      (err) => {
        if (inflight.get(key) === load) inflight.delete(key);
        throw err;
      },
    );
    inflight.set(key, load);
    return load;
  }

  function invalidate(key: string): void {
    values.delete(key);
    inflight.delete(key);
  }

  return { get, invalidate };
}
