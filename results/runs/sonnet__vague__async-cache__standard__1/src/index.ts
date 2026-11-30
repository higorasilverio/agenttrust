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
  startedAt: number;
  settled: boolean;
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
  const entries = new Map<string, Entry<T>>();

  return {
    get(key) {
      const existing = entries.get(key);
      if (existing) {
        // In-flight loads are shared; settled values are used until they expire.
        if (!existing.settled || now() - existing.startedAt < ttlMs) return existing.promise;
        entries.delete(key);
      }
      const entry: Entry<T> = { promise: undefined as unknown as Promise<T>, startedAt: now(), settled: false };
      entry.promise = (async () => loader(key))().then(
        (v) => {
          entry.settled = true;
          return v;
        },
        (e) => {
          // Never keep failures (only remove if still ours).
          if (entries.get(key) === entry) entries.delete(key);
          throw e;
        },
      );
      entries.set(key, entry);
      return entry.promise;
    },
    invalidate(key) {
      // Dropping the entry also stops an in-flight load from being cached or
      // joined by later callers.
      entries.delete(key);
    },
  };
}
