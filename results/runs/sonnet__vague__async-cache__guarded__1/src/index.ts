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
  /** undefined while the load is still in flight. */
  expiresAt?: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (
    options === null ||
    typeof options !== 'object' ||
    typeof options.ttlMs !== 'number' ||
    !Number.isFinite(options.ttlMs) ||
    options.ttlMs < 0 ||
    (options.now !== undefined && typeof options.now !== 'function')
  ) {
    throw new RangeError('Invalid cache options: ttlMs must be a finite number >= 0 and now a function');
  }
  const { ttlMs } = options;
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry<T>>();

  return {
    get(key) {
      const existing = entries.get(key);
      if (existing && (existing.expiresAt === undefined || now() < existing.expiresAt)) {
        return existing.promise;
      }
      const entry = {} as Entry<T>;
      entry.promise = (async () => loader(key))().then(
        (value) => {
          // Only keep the value if it was not invalidated/replaced meanwhile.
          if (entries.get(key) === entry) entry.expiresAt = now() + ttlMs;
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
