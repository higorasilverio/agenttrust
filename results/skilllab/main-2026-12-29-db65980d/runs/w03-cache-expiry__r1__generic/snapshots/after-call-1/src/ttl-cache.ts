export type TtlCacheOptions = {
  /** How long a stored value stays fresh, in milliseconds. Finite, greater than 0. */
  ttlMs: number;
  /** The current time in milliseconds. The only time source of the cache. */
  now: () => number;
};

/** An in-memory cache. A value is loaded on demand and expires after `ttlMs`. */
export class TtlCache<V> {
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly values = new Map<string, { value: V; storedAt: number }>();
  private readonly loads = new Map<string, Promise<V>>();

  constructor(options: TtlCacheOptions) {
    if (!Number.isFinite(options.ttlMs) || options.ttlMs <= 0) {
      throw new RangeError('ttlMs must be a finite number greater than 0');
    }
    this.ttlMs = options.ttlMs;
    this.now = options.now;
  }

  /** The fresh value of the key, or the value the loader gives. */
  get(key: string, loader: () => Promise<V>): Promise<V> {
    if (typeof key !== 'string' || key === '') {
      return Promise.reject(new TypeError('key must be a non-empty string'));
    }

    const entry = this.values.get(key);
    if (entry) {
      if (this.now() - entry.storedAt < this.ttlMs) {
        return Promise.resolve(entry.value);
      }
      this.values.delete(key);
    }

    const pending = this.loads.get(key);
    if (pending) return pending;

    // The loader runs in a microtask, so `load` is registered before it starts,
    // even if it throws or calls `get` for the same key.
    const load: Promise<V> = Promise.resolve()
      .then(() => loader())
      .then(
        (value) => {
          // A load that is no longer registered was invalidated: do not store it.
          if (this.loads.get(key) === load) {
            this.loads.delete(key);
            this.values.set(key, { value, storedAt: this.now() });
          }
          return value;
        },
        (error: unknown) => {
          if (this.loads.get(key) === load) this.loads.delete(key);
          throw error;
        },
      );
    this.loads.set(key, load);
    return load;
  }

  /** Forgets the value of the key. */
  invalidate(key: string): void {
    this.values.delete(key);
    this.loads.delete(key);
  }
}
