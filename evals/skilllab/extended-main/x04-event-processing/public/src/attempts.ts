/** Counts handler runs per event id. */
export class AttemptCounter {
  private readonly counts = new Map<string, number>();

  /** Adds one run for this id and returns the new count. The first call returns 1. */
  next(id: string): number {
    const count = (this.counts.get(id) ?? 0) + 1;
    this.counts.set(id, count);
    return count;
  }

  /** Runs counted so far for this id. */
  count(id: string): number {
    return this.counts.get(id) ?? 0;
  }

  /** Forgets the count of this id. */
  clear(id: string): void {
    this.counts.delete(id);
  }
}
