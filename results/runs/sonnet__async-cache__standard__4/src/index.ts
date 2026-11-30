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

  const values = new Map<string, { value: T; loadedAt: number }>();
  const inflight = new Map<string, Promise<T>>();

  function get(key: string): Promise<T> {
    const entry = values.get(key);
    if (entry) {
      const age = now() - entry.loadedAt;
      if (age >= 0 && age < ttlMs) return Promise.resolve(entry.value);
      values.delete(key);
    }
    const pending = inflight.get(key);
    if (pending) return pending;

    const p: Promise<T> = (async () => loader(key))().then(
      (value) => {
        // Only store if this load was not invalidated meanwhile.
        if (inflight.get(key) === p) {
          inflight.delete(key);
          values.set(key, { value, loadedAt: now() });
        }
        return value;
      },
      (err) => {
        if (inflight.get(key) === p) inflight.delete(key);
        throw err;
      },
    );
    inflight.set(key, p);
    return p;
  }

  function invalidate(key: string): void {
    values.delete(key);
    inflight.delete(key);
  }

  return { get, invalidate };
}
