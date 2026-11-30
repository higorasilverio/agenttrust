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
  if (!Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, { value: T; loadedAt: number }>();
  const inflight = new Map<string, Promise<T>>();
  // Bumped by invalidate(); a load only stores its value if the generation is unchanged.
  const generations = new Map<string, number>();
  const generationOf = (key: string) => generations.get(key) ?? 0;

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
      const generation = generationOf(key);
      const promise: Promise<T> = new Promise<T>((resolve) => resolve(loader(key)))
        .then((value) => {
          if (generationOf(key) === generation) {
            entries.set(key, { value, loadedAt: now() });
          }
          return value;
        })
        .finally(() => {
          if (inflight.get(key) === promise) inflight.delete(key);
        });
      inflight.set(key, promise);
      return promise;
    },
    invalidate(key: string): void {
      generations.set(key, generationOf(key) + 1);
      entries.delete(key);
      inflight.delete(key);
    },
  };
}
