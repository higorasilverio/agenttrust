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
  value?: T;
  expiresAt?: number;
  /** Load in progress. */
  pending?: Promise<T>;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof loader !== 'function') throw new RangeError('loader must be a function');
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options are required');
  }
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError('ttlMs must be a positive finite number');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, Entry<T>>();

  return {
    get(key) {
      const entry = entries.get(key);
      if (entry) {
        if (entry.pending) return entry.pending;
        if (now() < entry.expiresAt!) return Promise.resolve(entry.value as T);
      }
      // Each load owns its entry object; invalidate removes it from the map,
      // so a late result from a stale load is never stored or shared.
      const fresh: Entry<T> = {};
      const startedAt = now();
      fresh.pending = (async () => loader(key))().then(
        (value) => {
          if (entries.get(key) === fresh) {
            fresh.value = value;
            fresh.expiresAt = startedAt + ttlMs;
            fresh.pending = undefined;
          }
          return value;
        },
        (err) => {
          if (entries.get(key) === fresh) entries.delete(key);
          throw err;
        },
      );
      entries.set(key, fresh);
      return fresh.pending;
    },
    invalidate(key) {
      entries.delete(key);
    },
  };
}
