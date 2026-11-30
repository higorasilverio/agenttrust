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
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  if (typeof options.ttlMs !== 'number' || !Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  const values = new Map<string, { value: T; expiresAt: number }>();
  const inflight = new Map<string, Promise<T>>();
  return {
    async get(key) {
      const hit = values.get(key);
      if (hit && now() < hit.expiresAt) return hit.value;
      const existing = inflight.get(key);
      if (existing) return existing;
      // A load only touches the cache while it is still the current one for
      // its key; invalidate() makes any running load stale.
      const p: Promise<T> = loader(key).then(
        (v) => {
          if (inflight.get(key) === p) {
            inflight.delete(key);
            values.set(key, { value: v, expiresAt: now() + options.ttlMs });
          }
          return v;
        },
        (e) => {
          if (inflight.get(key) === p) inflight.delete(key);
          throw e;
        },
      );
      inflight.set(key, p);
      return p;
    },
    invalidate(key) {
      values.delete(key);
      inflight.delete(key);
    },
  };
}
