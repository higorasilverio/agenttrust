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
    throw new RangeError('ttlMs must be a number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, { value: T; loadedAt: number }>();
  const inflight = new Map<string, Promise<T>>();

  return {
    get(key: string): Promise<T> {
      const hit = entries.get(key);
      if (hit && now() - hit.loadedAt < options.ttlMs) {
        return Promise.resolve(hit.value);
      }
      const pending = inflight.get(key);
      if (pending) {
        return pending;
      }
      const load: Promise<T> = Promise.resolve()
        .then(() => loader(key))
        .then(
          (value) => {
            if (inflight.get(key) === load) {
              entries.set(key, { value, loadedAt: now() });
              inflight.delete(key);
            }
            return value;
          },
          (error: unknown) => {
            if (inflight.get(key) === load) {
              inflight.delete(key);
            }
            throw error;
          },
        );
      inflight.set(key, load);
      return load;
    },
    invalidate(key: string): void {
      entries.delete(key);
      inflight.delete(key);
    },
  };
}
