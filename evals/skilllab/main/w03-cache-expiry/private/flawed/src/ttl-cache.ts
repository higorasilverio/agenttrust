export type TtlCacheOptions = {
  /** How long a stored value stays fresh, in milliseconds. Finite, greater than 0. */
  ttlMs: number;
  /** The current time in milliseconds. The only time source of the cache. */
  now: () => number;
};

type Entry<V> = { value: V; storedAt: number };

// Flawed: a value that is exactly ttlMs old is still served (wrong TTL boundary).
/** An in-memory cache. A value is loaded on demand and expires after `ttlMs`. */
export class TtlCache<V> {
  private readonly ttlMs: number;
  private readonly now: () => number;
  private readonly values = new Map<string, Entry<V>>();
  private readonly loads = new Map<string, Promise<V>>();

  constructor(options: TtlCacheOptions) {
    if (!Number.isFinite(options.ttlMs) || options.ttlMs <= 0) throw new RangeError('ttlMs must be a finite number greater than 0');
    this.ttlMs = options.ttlMs;
    this.now = options.now;
  }

  get(key: string, loader: () => Promise<V>): Promise<V> {
    if (typeof key !== 'string' || key.length === 0) return Promise.reject(new TypeError('key must be a non-empty string'));

    const entry = this.values.get(key);
    if (entry) {
      if (this.now() - entry.storedAt <= this.ttlMs) return Promise.resolve(entry.value);
      this.values.delete(key);
    }

    const running = this.loads.get(key);
    if (running) return running;

    // A load only writes to the cache while it is still the current load of its key.
    const load: Promise<V> = loader().then(
      (value) => {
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

  invalidate(key: string): void {
    this.values.delete(key);
    this.loads.delete(key);
  }
}
