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
  value: T;
  /** The value is fresh while `now() < expiresAt`. */
  expiresAt: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError(`ttlMs must be a finite number greater than 0, got ${String(ttlMs)}`);
  }
  const now = options.now ?? Date.now;

  const entries = new Map<string, Entry<T>>();
  /** The load currently in progress for each key. */
  const inflight = new Map<string, Promise<T>>();

  function startLoad(key: string): Promise<T> {
    // Wrapping in a new Promise turns synchronous throws from the loader into rejections.
    const promise: Promise<T> = new Promise<T>((resolve) => resolve(loader(key))).then(
      (value) => {
        // Store only if this load is still the current one. An invalidation
        // (or a newer load) in the meantime makes this result too old.
        if (inflight.get(key) === promise) {
          inflight.delete(key);
          entries.set(key, { value, expiresAt: now() + ttlMs });
        }
        return value;
      },
      (error: unknown) => {
        if (inflight.get(key) === promise) {
          inflight.delete(key);
        }
        throw error;
      },
    );
    inflight.set(key, promise);
    return promise;
  }

  return {
    get(key: string): Promise<T> {
      const entry = entries.get(key);
      if (entry !== undefined) {
        if (now() < entry.expiresAt) {
          return Promise.resolve(entry.value);
        }
        entries.delete(key);
      }
      const pending = inflight.get(key);
      if (pending !== undefined) {
        return pending;
      }
      return startLoad(key);
    },

    invalidate(key: string): void {
      entries.delete(key);
      inflight.delete(key);
    },
  };
}
