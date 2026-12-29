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

    const entry = this.values.get(key);
    if (entry) {
      if (this.now() - entry.loadedAt < this.ttlMs) {
        return Promise.resolve(entry.value);
      }
      this.values.delete(key);
    }

    const running = this.loads.get(key);
    if (running) return running;

    let resolve!: (value: V) => void;
    let reject!: (error: unknown) => void;
    const load = new Promise<V>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    // Registered before the loader runs, so a loader that calls get or
    // invalidate for its own key already sees this load.
    this.loads.set(key, load);

    // A load that was invalidated is no longer registered: it settles its
    // waiting callers but must not touch the cache.
    const succeed = (value: V) => {
      if (this.loads.get(key) === load) {
        this.loads.delete(key);
        this.values.set(key, { value, loadedAt: this.now() });
      }
      resolve(value);
    };
    const fail = (error: unknown) => {
      if (this.loads.get(key) === load) this.loads.delete(key);
      reject(error);
    };

    try {
      loader().then(succeed, fail);
    } catch (error) {
      fail(error);
    }
    return load;
  }

  /** Forgets the value of the key. */
  invalidate(key: string): void {
    this.values.delete(key);
    this.loads.delete(key);
  }
}
