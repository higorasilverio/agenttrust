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
  if (typeof loader !== 'function') throw new RangeError('loader must be a function');
  if (!options || typeof options.ttlMs !== 'number' || !Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const ttlMs = options.ttlMs;
  const now = options.now ?? Date.now;

  const values = new Map<string, { value: T; expiresAt: number }>();
  const inflight = new Map<string, { promise: Promise<T> }>();

  return {
    get(key) {
      const hit = values.get(key);
      if (hit) {
        if (now() < hit.expiresAt) return Promise.resolve(hit.value);
        values.delete(key);
      }
      const existing = inflight.get(key);
      if (existing) return existing.promise;

      // Register the entry before calling the loader, so a synchronous throw is cleaned up too.
      const entry = {} as { promise: Promise<T> };
      inflight.set(key, entry);
      entry.promise = (async () => {
        try {
          const value = await loader(key);
          // Store only if not invalidated meanwhile (this load is still the current one).
          // The TTL counts from when the value was loaded (load completion).
          if (inflight.get(key) === entry) values.set(key, { value, expiresAt: now() + ttlMs });
          return value;
        } finally {
          if (inflight.get(key) === entry) inflight.delete(key);
        }
      })();
      return entry.promise;
    },
    invalidate(key) {
      values.delete(key);
      inflight.delete(key);
    },
  };
}
