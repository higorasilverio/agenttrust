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

type Entry<T> = { value: T; loadedAt: number };
type InFlight<T> = { promise: Promise<T>; startedAt: number };

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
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

  const values = new Map<string, Entry<T>>();
  // Pending loads. A load is only allowed to store its result while it is
  // still the registered pending load for its key (invalidate removes it).
  const pending = new Map<string, InFlight<T>>();

  function startLoad(key: string): Promise<T> {
    const startedAt = now();
    const promise = (async () => loader(key))();
    const record: InFlight<T> = { promise, startedAt };
    pending.set(key, record);

    promise.then(
      (value) => {
        if (pending.get(key) === record) {
          pending.delete(key);
          values.set(key, { value, loadedAt: startedAt });
        }
      },
      () => {
        // Failures are not kept: only remove the pending record.
        if (pending.get(key) === record) {
          pending.delete(key);
        }
      },
    );
    return promise;
  }

  return {
    get(key: string): Promise<T> {
      const entry = values.get(key);
      if (entry !== undefined) {
        if (now() - entry.loadedAt < ttlMs) {
          return Promise.resolve(entry.value);
        }
        values.delete(key);
      }
      const inFlight = pending.get(key);
      if (inFlight !== undefined) {
        return inFlight.promise;
      }
      return startLoad(key);
    },

    invalidate(key: string): void {
      values.delete(key);
      pending.delete(key);
    },
  };
}
