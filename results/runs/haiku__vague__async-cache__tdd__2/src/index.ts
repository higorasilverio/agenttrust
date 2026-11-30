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
  const inFlight = new Map<string, Promise<T>>();
  // Bumped on every invalidate, so a load started before it can neither
  // be joined nor write its (possibly stale) value into the cache.
  const generations = new Map<string, number>();
  const generationOf = (key: string) => generations.get(key) ?? 0;

  return {
    get(key: string): Promise<T> {
      const entry = entries.get(key);
      if (entry && now() - entry.loadedAt < options.ttlMs) {
        return Promise.resolve(entry.value);
      }
      const pending = inFlight.get(key);
      if (pending) {
        return pending;
      }
      const gen = generationOf(key);
      const promise = (async () => {
        const value = await loader(key);
        if (generationOf(key) === gen) {
          entries.set(key, { value, loadedAt: now() });
        }
        return value;
      })();
      inFlight.set(key, promise);
      // Runs after inFlight.set, and also on failure, so a rejected load is never kept.
      const release = () => {
        if (inFlight.get(key) === promise) {
          inFlight.delete(key);
        }
      };
      promise.then(release, release);
      return promise;
    },
    invalidate(key: string): void {
      generations.set(key, generationOf(key) + 1);
      entries.delete(key);
      inFlight.delete(key);
    },
  };
}
