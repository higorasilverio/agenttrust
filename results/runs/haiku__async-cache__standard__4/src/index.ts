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

type Stored<T> = {
  value: T;
  /** Value is fresh while `now() < expiresAt`. */
  expiresAt: number;
};

type InFlight<T> = {
  /** Identity of this load. Used to detect invalidation. */
  token: object;
  promise: Promise<T>;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError(`ttlMs must be a finite number greater than 0, got ${String(ttlMs)}`);
  }
  const clock: () => number = options.now ?? (() => Date.now());

  const values = new Map<string, Stored<T>>();
  const inFlight = new Map<string, InFlight<T>>();

  function startLoad(key: string): Promise<T> {
    const token = {};
    let promise: Promise<T>;
    try {
      promise = Promise.resolve(loader(key));
    } catch (error) {
      promise = Promise.reject(error);
    }
    inFlight.set(key, { token, promise });

    promise.then(
      (value) => {
        // Only store the result if this load is still the current one.
        // An invalidation in the meantime removes it from `inFlight`.
        if (inFlight.get(key)?.token !== token) return;
        inFlight.delete(key);
        values.set(key, { value, expiresAt: clock() + ttlMs });
      },
      () => {
        // Failures are not cached.
        if (inFlight.get(key)?.token === token) inFlight.delete(key);
      },
    );

    return promise;
  }

  return {
    get(key: string): Promise<T> {
      const stored = values.get(key);
      if (stored) {
        if (clock() < stored.expiresAt) {
          return Promise.resolve(stored.value);
        }
        // Expired: never return it again.
        values.delete(key);
      }

      const pending = inFlight.get(key);
      if (pending) {
        return pending.promise;
      }

      return startLoad(key);
    },

    invalidate(key: string): void {
      values.delete(key);
      inFlight.delete(key);
    },
  };
}
