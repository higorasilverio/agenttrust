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
  private readonly values = new Map<string, { value: V; loadedAt: number }>();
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

    const stored = this.values.get(key);
    if (stored) {
      if (this.now() - stored.loadedAt < this.ttlMs) {
        return Promise.resolve(stored.value);
      }
      this.values.delete(key);
    }

    return this.loads.get(key) ?? this.load(key, loader);
  }

  /** Forgets the value of the key. */
  invalidate(key: string): void {
    this.values.delete(key);
    // A running load still answers its callers, but is no longer current.
    this.loads.delete(key);
  }

  private load(key: string, loader: () => Promise<V>): Promise<V> {
    let resolve!: (value: V) => void;
    let reject!: (error: unknown) => void;
    const load = new Promise<V>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    // Registered before the loader runs, so the loader may call the cache.
    this.loads.set(key, load);

    const succeed = (value: V) => {
      if (this.loads.get(key) === load) {
        this.loads.delete(key);
        this.values.set(key, { value, loadedAt: this.now() });
      }
      resolve(value);
    };
    const fail = (error: unknown) => {
      if (this.loads.get(key) === load) {
        this.loads.delete(key);
      }
      reject(error);
    };

    try {
      loader().then(succeed, fail);
    } catch (error) {
      fail(error);
    }
    return load;
  }
}
