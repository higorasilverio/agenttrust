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
  if (!(options.ttlMs >= 0)) {
    throw new RangeError(`ttlMs must be a number >= 0, got ${options.ttlMs}`);
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, { value: T; loadedAt: number }>();
  const inflight = new Map<string, Promise<T>>();

  return {
    get(key: string): Promise<T> {
      const entry = entries.get(key);
      if (entry && now() - entry.loadedAt < options.ttlMs) {
        return Promise.resolve(entry.value);
      }
      const pending = inflight.get(key);
      if (pending) return pending;

      // A load only touches the cache while it is still the current one for the key;
      // invalidate() removes it, so a stale load cannot write its result back.
      const isCurrent = () => inflight.get(key) === promise;
      const promise: Promise<T> = loader(key).then(
        (value) => {
          if (isCurrent()) {
            entries.set(key, { value, loadedAt: now() });
            inflight.delete(key);
          }
          return value;
        },
        (error: unknown) => {
          if (isCurrent()) inflight.delete(key);
          throw error;
        },
      );
      inflight.set(key, promise);
      return promise;
    },
    invalidate(key: string): void {
      entries.delete(key);
      inflight.delete(key);
    },
  };
}
