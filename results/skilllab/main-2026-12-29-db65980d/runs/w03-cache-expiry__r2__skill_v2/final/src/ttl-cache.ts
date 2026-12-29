export type TtlCacheOptions = {
  /** How long a stored value stays fresh, in milliseconds. Finite, greater than 0. */
  ttlMs: number;
  /** The current time in milliseconds. The only time source of the cache. */
  now: () => number;
};

/** An in-memory cache. A value is loaded on demand and expires after `ttlMs`. */
export class TtlCache<V> {
  readonly #ttlMs: number;
  readonly #now: () => number;
  readonly #values = new Map<string, { value: V; loadedAt: number }>();
  readonly #loads = new Map<string, Promise<V>>();

  constructor(options: TtlCacheOptions) {
    if (!Number.isFinite(options.ttlMs) || options.ttlMs <= 0) {
      throw new RangeError('ttlMs must be a finite number greater than 0');
    }
    this.#ttlMs = options.ttlMs;
    this.#now = options.now;
  }

  /** The fresh value of the key, or the value the loader gives. */
  get(key: string, loader: () => Promise<V>): Promise<V> {
    if (typeof key !== 'string' || key === '') {
      return Promise.reject(new TypeError('key must be a non-empty string'));
    }

    const stored = this.#values.get(key);
    if (stored) {
      if (this.#now() - stored.loadedAt < this.#ttlMs) {
        return Promise.resolve(stored.value);
      }
      this.#values.delete(key);
    }

    const pending = this.#loads.get(key);
    if (pending) return pending;

    let resolve!: (value: V) => void;
    let reject!: (error: unknown) => void;
    const load = new Promise<V>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    // Registered before the loader runs, so calls made from inside it see this load.
    this.#loads.set(key, load);

    const run = async () => {
      try {
        const value = await loader();
        // A load that is no longer registered was invalidated: do not store it.
        if (this.#loads.get(key) === load) {
          this.#values.set(key, { value, loadedAt: this.#now() });
          this.#loads.delete(key);
        }
        resolve(value);
      } catch (error) {
        if (this.#loads.get(key) === load) this.#loads.delete(key);
        reject(error);
      }
    };
    void run();

    return load;
  }

  /** Forgets the value of the key. */
  invalidate(key: string): void {
    this.#values.delete(key);
    this.#loads.delete(key);
  }
}
