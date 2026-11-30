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
  if (typeof loader !== 'function') throw new TypeError('loader must be a function');
  if (!options || typeof options.ttlMs !== 'number' || !Number.isFinite(options.ttlMs) || options.ttlMs < 0) {
    throw new RangeError('ttlMs must be a finite number >= 0');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }
  const ttlMs = options.ttlMs;
  const now = options.now ?? Date.now;

  const values = new Map<string, { value: T; expiresAt: number }>();
  const inflight = new Map<string, Promise<T>>();

  function get(key: string): Promise<T> {
    const hit = values.get(key);
    if (hit) {
      if (now() < hit.expiresAt) return Promise.resolve(hit.value);
      values.delete(key);
    }
    const pending = inflight.get(key);
    if (pending) return pending;

    let promise: Promise<T>;
    try {
      promise = Promise.resolve(loader(key));
    } catch (e) {
      return Promise.reject(e);
    }
    const tracked: Promise<T> = promise.then(
      (value) => {
        // Only store if this load was not invalidated meanwhile.
        if (inflight.get(key) === tracked) {
          inflight.delete(key);
          values.set(key, { value, expiresAt: now() + ttlMs });
        }
        return value;
      },
      (err) => {
        if (inflight.get(key) === tracked) inflight.delete(key);
        throw err;
      },
    );
    inflight.set(key, tracked);
    return tracked;
  }

  function invalidate(key: string): void {
    values.delete(key);
    inflight.delete(key);
  }

  return { get, invalidate };
}
