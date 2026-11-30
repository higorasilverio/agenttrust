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
  const ttlMs = options.ttlMs;
  const now = options.now ?? Date.now;

  type Entry = { promise: Promise<T>; expiresAt: number | null };
  const entries = new Map<string, Entry>();

  function get(key: string): Promise<T> {
    const existing = entries.get(key);
    if (existing) {
      if (existing.expiresAt === null || now() < existing.expiresAt) return existing.promise;
      entries.delete(key);
    }
    const entry: Entry = { promise: undefined as unknown as Promise<T>, expiresAt: null };
    entry.promise = (async () => loader(key))().then(
      (value) => {
        // Only keep the result if it was not invalidated meanwhile.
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
