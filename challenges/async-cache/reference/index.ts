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

type Entry<T> = { promise: Promise<T>; loadedAt?: number };

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const { ttlMs, now = Date.now } = options;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new RangeError('ttlMs must be a finite number greater than 0');

  const entries = new Map<string, Entry<T>>();

  return {
    get(key) {
      const current = entries.get(key);
      // loadedAt is missing while the load is in progress: share that load.
      if (current && (current.loadedAt === undefined || now() < current.loadedAt + ttlMs)) return current.promise;

      let load: Promise<T>;
      try {
        load = Promise.resolve(loader(key));
      } catch (error) {
        load = Promise.reject(error);
      }
      const entry: Entry<T> = { promise: load };
      // The entry is only updated while it is still the entry of this key.
      // After invalidate(), or after a newer load replaced it, its result is ignored by the cache.
      entry.promise = load.then(
        (value) => {
          if (entries.get(key) === entry) entry.loadedAt = now();
          return value;
        },
        (error) => {
          if (entries.get(key) === entry) entries.delete(key);
          throw error;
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
