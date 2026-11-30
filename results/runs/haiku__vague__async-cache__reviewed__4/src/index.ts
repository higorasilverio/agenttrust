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
  /** Shared promise for the load (pending or settled). */
  promise: Promise<T>;
  /** True once the load has succeeded. */
  done: boolean;
  /** Time after which a successful value is too old. Set when the load completes. */
  expiresAt: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { ttlMs, now = Date.now } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a number >= 0');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  // Only entries currently in this map can be returned by get().
  // invalidate() removes an entry, so a load that was still running at that
  // moment can never be stored or joined by a later get().
  const entries = new Map<string, Entry<T>>();

  return {
    get(key: string): Promise<T> {
      const existing = entries.get(key);
      // A pending load is always joined (single-flight).
      // A successful value is reused until it expires.
      // A failed load is removed on failure, so it is never reused.
      if (existing && (!existing.done || now() < existing.expiresAt)) {
        return existing.promise;
      }

      const entry = {
        done: false,
        expiresAt: 0,
      } as Entry<T>;
      // new Promise runs the loader synchronously and turns a sync throw into a rejection.
      entry.promise = new Promise<T>((resolve) => resolve(loader(key))).then(
        (value) => {
          entry.done = true;
          entry.expiresAt = now() + ttlMs;
          return value;
        },
        (error: unknown) => {
          if (entries.get(key) === entry) entries.delete(key);
          throw error;
        },
      );
      entries.set(key, entry);
      return entry.promise;
    },

    invalidate(key: string): void {
      entries.delete(key);
    },
  };
}
