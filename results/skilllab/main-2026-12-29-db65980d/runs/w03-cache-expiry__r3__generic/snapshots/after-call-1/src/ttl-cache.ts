export type TtlCacheOptions = {
  /** How long a stored value stays fresh, in milliseconds. Finite, greater than 0. */
  ttlMs: number;
  /** The current time in milliseconds. The only time source of the cache. */
  now: () => number;
};

type Stored<V> = { value: V; loadedAt: number };
/** One load in progress. Its identity tells whether it was invalidated. */
type Load<V> = { promise?: Promise<V> };

/** An in-memory cache. A value is loaded on demand and expires after `ttlMs`. */
export class TtlCache<V> {
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly values = new Map<string, Stored<V>>();
  private readonly loads = new Map<string, Load<V>>();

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

    const stored = this.values.get(key);
    if (stored) {
      if (this.now() - stored.loadedAt < this.ttlMs) {
        return Promise.resolve(stored.value);
      }
      this.values.delete(key);
    }

    const pending = this.loads.get(key)?.promise;
    if (pending) return pending;

    // Registered before the loader runs, so an invalidate from inside it counts.
    const load: Load<V> = {};
    this.loads.set(key, load);
    load.promise = this.run(key, load, loader);
    return load.promise;
  }

  /** Forgets the value of the key. */
  invalidate(key: string): void {
    this.values.delete(key);
    this.loads.delete(key);
  }

  private async run(key: string, load: Load<V>, loader: () => Promise<V>): Promise<V> {
    try {
      const value = await loader();
      if (this.loads.get(key) === load) {
        this.values.set(key, { value, loadedAt: this.now() });
      }
      return value;
    } finally {
      if (this.loads.get(key) === load) this.loads.delete(key);
    }
  }
}
