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
  if (typeof loader !== 'function') throw new RangeError('loader must be a function');
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options are required');
  }
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry<T>>();

  function get(key: string): Promise<T> {
    const existing = entries.get(key);
    if (existing) {
      if (existing.expiresAt === undefined || now() < existing.expiresAt) {
        return existing.promise;
      }
      entries.delete(key);
    }
    const entry = {} as Entry<T>;
    entry.promise = (async () => loader(key))().then(
      (value) => {
        // Only keep the result if this entry was not invalidated meanwhile.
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
  }

  function invalidate(key: string): void {
    entries.delete(key);
  }

  return { get, invalidate };
}
