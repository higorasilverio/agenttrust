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

    const pending = this.loads.get(key);
    if (pending) return pending;

    let start!: (result: Promise<V>) => void;
    const load: Promise<V> = new Promise<V>((resolve) => {
      start = resolve;
    }).then(
      (value) => {
        // A load that was invalidated is no longer registered: do not store it.
        if (this.loads.get(key) === load) {
          this.loads.delete(key);
          this.values.set(key, { value, loadedAt: this.now() });
        }
        return value;
      },
      (error: unknown) => {
        if (this.loads.get(key) === load) this.loads.delete(key);
        throw error;
      },
    );

    // Register before calling the loader, so a re-entrant call sees this load.
    this.loads.set(key, load);
    start(new Promise<V>((resolve) => resolve(loader())));
    return load;
  }

  /** Forgets the value of the key. */
  invalidate(key: string): void {
    this.values.delete(key);
    this.loads.delete(key);
  }
}
