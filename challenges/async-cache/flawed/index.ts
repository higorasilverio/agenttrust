// Plausible but wrong: invalidate() forgets the stored value but not the load in progress.
// A get() after the invalidation joins the old load, and the old result is stored as fresh.
export type Loader<T> = (key: string) => Promise<T>;

export type CacheOptions = {
  ttlMs: number;
  now?: () => number;
};

export type Cache<T> = {
  get(key: string): Promise<T>;
  invalidate(key: string): void;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const { ttlMs, now = Date.now } = options;
  if (!Number.isFinite(ttlMs) || ttlMs <= 0) throw new RangeError('ttlMs must be a finite number greater than 0');

  const values = new Map<string, { value: T; loadedAt: number }>();
  const loading = new Map<string, Promise<T>>();

  return {
    get(key) {
      const stored = values.get(key);
      if (stored && now() < stored.loadedAt + ttlMs) return Promise.resolve(stored.value);

      const inProgress = loading.get(key);
      if (inProgress) return inProgress;

      const load = loader(key).then(
        (value) => {
          values.set(key, { value, loadedAt: now() });
          loading.delete(key);
          return value;
        },
        (error) => {
          loading.delete(key);
          throw error;
        },
      );
      loading.set(key, load);
      return load;
    },
    invalidate(key) {
      values.delete(key);
    },
  };
}
