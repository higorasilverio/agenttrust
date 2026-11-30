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
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  if (typeof options.ttlMs !== 'number' || !Number.isFinite(options.ttlMs) || options.ttlMs <= 0) {
    throw new RangeError('ttlMs must be a positive finite number');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  type Entry = { promise: Promise<T>; loadedAt: number };
  const entries = new Map<string, Entry>();
  return {
    get(key) {
      const hit = entries.get(key);
      if (hit && now() - hit.loadedAt < options.ttlMs) return hit.promise;
      const entry: Entry = { loadedAt: now(), promise: undefined as unknown as Promise<T> };
      entry.promise = (async () => loader(key))();
      entries.set(key, entry);
      entry.promise.catch(() => {
        if (entries.get(key) === entry) entries.delete(key);
      });
      return entry.promise;
    },
    invalidate(key) {
      entries.delete(key);
    },
  };
}
