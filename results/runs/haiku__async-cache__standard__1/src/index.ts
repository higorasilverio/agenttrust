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

type Stored<T> = { value: T; expiresAt: number };
type InFlight<T> = { promise: Promise<T>; token: object };

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  const ttlMs = options.ttlMs;
  if (typeof ttlMs !== 'number' || !Number.isFinite(ttlMs) || ttlMs <= 0) {
    throw new RangeError('ttlMs must be a finite number greater than 0');
  }
  const now = options.now ?? Date.now;

  // Per-cache state. Keys are independent, so each key has at most one
  // stored value and at most one in-flight load.
  const values = new Map<string, Stored<T>>();
  const inflight = new Map<string, InFlight<T>>();

  function startLoad(key: string): Promise<T> {
    // A unique token identifies this load. If the key is invalidated while
    // the load runs, the entry for the key is replaced or removed, so the
    // token no longer matches and the old result is never stored.
    const token = {};

    let raw: Promise<T>;
    try {
      raw = Promise.resolve(loader(key));
    } catch (err) {
      raw = Promise.reject(err);
    }

    const promise = raw.then(
      (value) => {
        if (inflight.get(key)?.token === token) {
          inflight.delete(key);
          values.set(key, { value, expiresAt: now() + ttlMs });
        }
        return value;
      },
      (err: unknown) => {
        if (inflight.get(key)?.token === token) {
          inflight.delete(key);
        }
        throw err;
      },
    );

    inflight.set(key, { promise, token });
    return promise;
  }

  return {
    get(key: string): Promise<T> {
      const stored = values.get(key);
      if (stored) {
        if (now() < stored.expiresAt) {
          return Promise.resolve(stored.value);
        }
        // Expired: never serve it again, even if the reload fails.
        values.delete(key);
      }

      const pending = inflight.get(key);
      if (pending) {
        return pending.promise;
      }

      return startLoad(key);
    },

    invalidate(key: string): void {
      values.delete(key);
      inflight.delete(key);
    },
  };
}
