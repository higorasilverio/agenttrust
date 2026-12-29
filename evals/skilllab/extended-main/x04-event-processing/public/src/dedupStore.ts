/** Remembers event ids for a limited time. Used only by the consumer. */
export type DedupStore = {
  /** Is this id remembered at time `nowMs`? */
  has(id: string, nowMs: number): boolean;
  /** Remembers this id at time `nowMs`. */
  remember(id: string, nowMs: number): void;
};

export function createDedupStore(ttlMs: number): DedupStore {
  throw new Error('not implemented');
}
