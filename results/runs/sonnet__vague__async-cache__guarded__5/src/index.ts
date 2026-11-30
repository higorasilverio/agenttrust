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
  /** Undefined while the load is in flight. */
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
      const startedAt = now();
      let promise: Promise<T>;
      try {
        promise = Promise.resolve(loader(key));
      } catch (e) {
        promise = Promise.reject(e);
      }
      const entry: Entry<T> = { promise };
      entries.set(key, entry);
      promise.then(
        () => {
          // Only keep the value if not invalidated meanwhile.
          if (entries.get(key) === entry) entry.expiresAt = startedAt + ttlMs;
        },
        () => {
          if (entries.get(key) === entry) entries.delete(key);
        },
      );
      return promise;
    },
    invalidate(key) {
      entries.delete(key);
    },
  };
}
