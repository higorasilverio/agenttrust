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

type Entry<T> = { promise: Promise<T>; expiresAt: number | null };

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
  const entries = new Map<string, Entry<T>>();

  return {
    get(key) {
      const existing = entries.get(key);
      if (existing && (existing.expiresAt === null || now() < existing.expiresAt)) {
        return existing.promise;
      }
      const startedAt = now();
      const entry: Entry<T> = { promise: undefined as unknown as Promise<T>, expiresAt: null };
      entry.promise = (async () => loader(key))().then(
        (value) => {
          // TTL counts from load start (age of the value); skip if invalidated meanwhile.
          if (entries.get(key) === entry) entry.expiresAt = startedAt + ttlMs;
          return value;
        },
        (err) => {
          if (entries.get(key) === entry) entries.delete(key);
          throw err;
        },
      );
      entries.set(key, entry);
      return entry.promise;
    },
    invalidate(key) {
      entries.delete(key);
    },
  };
}
