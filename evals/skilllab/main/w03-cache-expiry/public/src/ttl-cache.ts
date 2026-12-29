export type TtlCacheOptions = {
  /** How long a stored value stays fresh, in milliseconds. Finite, greater than 0. */
  ttlMs: number;
  /** The current time in milliseconds. The only time source of the cache. */
  now: () => number;
};

/** An in-memory cache. A value is loaded on demand and expires after `ttlMs`. */
export class TtlCache<V> {
  constructor(options: TtlCacheOptions) {
    throw new Error('not implemented');
  }

  /** The fresh value of the key, or the value the loader gives. */
  get(key: string, loader: () => Promise<V>): Promise<V> {
    throw new Error('not implemented');
  }

  /** Forgets the value of the key. */
  invalidate(key: string): void {
    throw new Error('not implemented');
  }
}
