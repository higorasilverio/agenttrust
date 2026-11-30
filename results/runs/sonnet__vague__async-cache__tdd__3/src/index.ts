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
  if (!options || typeof options.ttlMs !== 'number' || !Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, { value: T; expiresAt: number }>();
  const inflight = new Map<string, Promise<T>>();
  return {
    async get(key) {
      const hit = entries.get(key);
      if (hit && now() < hit.expiresAt) return hit.value;
      const existing = inflight.get(key);
      if (existing) return existing;
      // The value is as old as the moment the load started.
      const startedAt = now();
      const p: Promise<T> = (async () => loader(key))().then(
        (value) => {
          // Only the current load may touch the cache; invalidate() makes older loads stale.
          if (inflight.get(key) === p) {
            inflight.delete(key);
            entries.set(key, { value, expiresAt: startedAt + options.ttlMs });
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
