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
  if (typeof options.ttlMs !== 'number' || Number.isNaN(options.ttlMs) || options.ttlMs < 0) {
    throw new RangeError('ttlMs must be a number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const now = options.now ?? Date.now;
  const entries = new Map<string, { value: T; loadedAt: number }>();
  const inflight = new Map<string, Promise<T>>();
  // Bumped by invalidate(); a load started under an older generation must not store its result.
  const generation = new Map<string, number>();
  const gen = (key: string) => generation.get(key) ?? 0;

  return {
    get(key: string): Promise<T> {
      const hit = entries.get(key);
      if (hit && now() - hit.loadedAt < options.ttlMs) {
        return Promise.resolve(hit.value);
      }
      const pending = inflight.get(key);
      if (pending) return pending;

      const started = gen(key);
      const p = (async () => {
        const value = await loader(key);
        if (gen(key) === started) {
          entries.set(key, { value, loadedAt: now() });
        }
        return value;
      })();
      inflight.set(key, p);
      p.finally(() => {
        if (inflight.get(key) === p) inflight.delete(key);
      }).catch(() => {});
      return p;
    },
    invalidate(key: string): void {
      entries.delete(key);
      inflight.delete(key);
      generation.set(key, gen(key) + 1);
    },
  };
}
