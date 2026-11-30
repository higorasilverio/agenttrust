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
  promise: Promise<T>;
  /** True once the loader has resolved successfully. */
  settled: boolean;
  /** Time after which a settled value must not be used. */
  expiresAt: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (typeof loader !== 'function') {
    throw new RangeError('loader must be a function');
  }
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const { ttlMs, now = Date.now } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a number >= 0');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const entries = new Map<string, Entry<T>>();

  function get(key: string): Promise<T> {
    const existing = entries.get(key);
    // Join a load that is still in flight, or use a value that has not expired.
    if (existing && (!existing.settled || now() < existing.expiresAt)) {
      return existing.promise;
    }

    const entry: Entry<T> = {
      promise: undefined as unknown as Promise<T>,
      settled: false,
      expiresAt: Infinity,
    };
    entry.promise = (async () => loader(key))().then(
      (value) => {
        // The value counts as loaded now, so its ttl starts here.
        entry.settled = true;
        entry.expiresAt = now() + ttlMs;
        return value;
      },
      (error: unknown) => {
        // Do not keep failures: drop the entry so the next get retries.
        if (entries.get(key) === entry) entries.delete(key);
        throw error;
      },
    );
    entries.set(key, entry);
    return entry.promise;
  }

  function invalidate(key: string): void {
    // Removing the entry means later gets load again. A load already in
    // flight can no longer be joined, and its result is never stored because
    // the failure/success handlers only touch the entry they were created for.
    entries.delete(key);
  }

  return { get, invalidate };
}
