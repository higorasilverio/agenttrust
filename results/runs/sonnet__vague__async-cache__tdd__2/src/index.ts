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
    throw new RangeError('options are required');
  }
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError('ttlMs must be a positive finite number');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, { value: T; expires: number }>();
  // A load is "current" only while it is the one registered for its key.
  const inflight = new Map<string, Promise<T>>();

  return {
    get(key) {
      const hit = entries.get(key);
      if (hit && now() < hit.expires) return Promise.resolve(hit.value);
      const existing = inflight.get(key);
      if (existing) return existing;
      const p: Promise<T> = loader(key).then(
        (value) => {
          if (inflight.get(key) === p) {
            inflight.delete(key);
            entries.set(key, { value, expires: now() + ttlMs });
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
    },
    invalidate(key) {
      entries.delete(key);
      inflight.delete(key);
    },
  };
}
