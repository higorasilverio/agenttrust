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
  /** Set once the load has succeeded. */
  value?: T;
  /** True once `value` is set. */
  loaded: boolean;
  /** Time the load started; the TTL is measured from here. */
  startedAt: number;
  /** Shared in-flight load for this key. */
  promise: Promise<T>;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a non-negative number');
  }
  const now = options.now ?? Date.now;
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const entries = new Map<string, Entry<T>>();

  function startLoad(key: string): Entry<T> {
    const startedAt = now();
    const entry: Entry<T> = {
      loaded: false,
      startedAt,
      promise: undefined as unknown as Promise<T>,
    };
    entry.promise = new Promise<T>((resolve) => resolve(loader(key))).then(
      (value) => {
        // Only keep the result if this load is still the current one
        // (it was not invalidated while in flight).
        if (entries.get(key) === entry) {
          entry.value = value;
          entry.loaded = true;
        }
        return value;
      },
      (error: unknown) => {
        // Do not keep failures: the next get tries again.
        if (entries.get(key) === entry) {
          entries.delete(key);
        }
        throw error;
      },
    );
    entries.set(key, entry);
    return entry;
  }

  return {
    get(key: string): Promise<T> {
      const existing = entries.get(key);
      if (existing) {
        if (existing.loaded && now() - existing.startedAt < ttlMs) {
          return Promise.resolve(existing.value as T);
        }
        if (!existing.loaded) {
          // Load already in flight: share it.
          return existing.promise;
        }
        // Loaded but too old: fall through and reload.
      }
      return startLoad(key).promise;
    },

    invalidate(key: string): void {
      // Removing the entry also detaches any in-flight load, so its
      // result will not be stored and later gets start a fresh load.
      entries.delete(key);
    },
  };
}
