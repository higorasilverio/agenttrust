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
  /** Promise for the load started for this entry (resolves with the value). */
  promise: Promise<T>;
  /** True once the load has succeeded and `value`/`loadedAt` are set. */
  ready: boolean;
  value?: T;
  loadedAt?: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { ttlMs, now = Date.now } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError(`ttlMs must be a number >= 0, got ${String(ttlMs)}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const entries = new Map<string, Entry<T>>();

  function startLoad(key: string): Promise<T> {
    // Each load gets its own entry object. If the entry is removed from the
    // map (by invalidate or by a failure) before the load finishes, its result
    // is not stored, so it can never be served by a later get.
    const entry = { ready: false } as Entry<T>;
    entry.promise = (async () => {
      try {
        const value = await loader(key);
        if (entries.get(key) === entry) {
          entry.value = value;
          entry.loadedAt = now();
          entry.ready = true;
        }
        return value;
      } catch (err) {
        if (entries.get(key) === entry) {
          entries.delete(key);
        }
        throw err;
      }
    })();
    entries.set(key, entry);
    return entry.promise;
  }

  return {
    get(key: string): Promise<T> {
      const entry = entries.get(key);
      if (entry) {
        if (!entry.ready) {
          // A load is already in flight: share it.
          return entry.promise;
        }
        if (now() - (entry.loadedAt as number) < ttlMs) {
          return Promise.resolve(entry.value as T);
        }
      }
      return startLoad(key);
    },

    invalidate(key: string): void {
      entries.delete(key);
    },
  };
}
