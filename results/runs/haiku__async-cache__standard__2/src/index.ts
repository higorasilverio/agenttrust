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

type StoredValue<T> = { value: T; expiresAt: number };
type InFlight<T> = { promise: Promise<T>; token: object };

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError('ttlMs must be a finite number greater than 0');
  }
  const now = options.now ?? (() => Date.now());

  // Fresh values, by key. Only present while fresh (or until discovered expired).
  const values = new Map<string, StoredValue<T>>();
  // Loads in progress, by key. The token identifies this specific load so that
  // a load invalidated mid-flight can never write into the cache.
  const inFlight = new Map<string, InFlight<T>>();

  function get(key: string): Promise<T> {
    const stored = values.get(key);
    if (stored) {
      if (now() < stored.expiresAt) {
        return Promise.resolve(stored.value);
      }
      values.delete(key);
    }

    const pending = inFlight.get(key);
    if (pending) {
      return pending.promise;
    }

    const token = {};
    const promise = (async () => loader(key))();
    inFlight.set(key, { promise, token });

    promise.then(
      (value) => {
        if (inFlight.get(key)?.token !== token) return; // invalidated mid-load
        inFlight.delete(key);
        values.set(key, { value, expiresAt: now() + ttlMs });
      },
      () => {
        if (inFlight.get(key)?.token !== token) return;
        inFlight.delete(key); // failures are not cached
      },
    );

    return promise;
  }

  function invalidate(key: string): void {
    values.delete(key);
    inFlight.delete(key);
  }

  return { get, invalidate };
}
