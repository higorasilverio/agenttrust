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
  if (!options || typeof options !== 'object') throw new RangeError('options required');
  const { ttlMs } = options;
  const now = options.now ?? Date.now;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (typeof now !== 'function') throw new RangeError('now must be a function');

  type Entry = { promise: Promise<T>; expiresAt?: number };
  const entries = new Map<string, Entry>();

  return {
    get(key) {
      const existing = entries.get(key);
      if (existing && (existing.expiresAt === undefined || now() < existing.expiresAt)) {
        return existing.promise;
      }
      const entry: Entry = {
        promise: (async () => loader(key))().then(
          (v) => {
            // Only keep the value if not invalidated/replaced meanwhile.
            if (entries.get(key) === entry) entry.expiresAt = now() + ttlMs;
            return v;
          },
          (e) => {
            if (entries.get(key) === entry) entries.delete(key);
            throw e;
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
