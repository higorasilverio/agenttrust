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

type Entry<T> = {
  promise: Promise<T>;
  /** Set once the load succeeded. */
  expiresAt?: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (!options || typeof options.ttlMs !== 'number' || !Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const ttlMs = options.ttlMs;
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry<T>>();

  return {
    get(key) {
      const existing = entries.get(key);
      if (existing) {
        if (existing.expiresAt === undefined || now() < existing.expiresAt) {
          return existing.promise;
        }
        entries.delete(key);
      }
      const entry: Entry<T> = {
        promise: Promise.resolve()
          .then(() => loader(key))
          .then(
            (value) => {
              // Only cache if not invalidated/replaced while loading.
              if (entries.get(key) === entry) entry.expiresAt = now() + ttlMs;
              return value;
            },
            (err) => {
              if (entries.get(key) === entry) entries.delete(key);
              throw err;
            },
          ),
      };
      entries.set(key, entry);
      return entry.promise;
    },
    invalidate(key) {
      entries.delete(key);
    },
  };
}
