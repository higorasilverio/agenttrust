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
  /** Set once a load has succeeded and the value is stored. */
  value?: { data: T; expiresAt: number };
  /** The load in progress, if any. */
  inFlight?: Promise<T>;
  /** Bumped on every invalidate; loads from an older generation never store. */
  generation: number;
};

export function createCache<T>(loader: Loader<T>, options: CacheOptions): Cache<T> {
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const { ttlMs } = options;
  if (typeof ttlMs !== 'number' || Number.isNaN(ttlMs) || ttlMs < 0) {
    throw new RangeError('ttlMs must be a non-negative number');
  }
  const now = options.now ?? Date.now;
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const entries = new Map<string, Entry<T>>();

  const entryFor = (key: string): Entry<T> => {
    let entry = entries.get(key);
    if (!entry) {
      entry = { generation: 0 };
      entries.set(key, entry);
    }
    return entry;
  };

  const startLoad = (key: string, entry: Entry<T>): Promise<T> => {
    const generation = entry.generation;
    const load = async (): Promise<T> => {
      const data = await loader(key);
      // Store only if no invalidate happened while loading.
      if (entry.generation === generation) {
        entry.value = { data, expiresAt: now() + ttlMs };
      }
      return data;
    };
    // Yield first so a synchronous throw from the loader becomes a rejection.
    const promise: Promise<T> = Promise.resolve()
      .then(load)
      .finally(() => {
        if (entry.inFlight === promise) {
          entry.inFlight = undefined;
        }
      });
    entry.inFlight = promise;
    return promise;
  };

  return {
    get(key: string): Promise<T> {
      const entry = entryFor(key);
      if (entry.value && now() < entry.value.expiresAt) {
        return Promise.resolve(entry.value.data);
      }
      entry.value = undefined;
      if (entry.inFlight) {
        return entry.inFlight;
      }
      return startLoad(key, entry);
    },

    invalidate(key: string): void {
      const entry = entries.get(key);
      if (!entry) {
        return;
      }
      entry.generation += 1;
      entry.value = undefined;
      entry.inFlight = undefined;
    },
  };
}
