/** Remembers the result of every event id that was processed. */
export class ProcessedEvents {
  private readonly results = new Map<string, unknown>();

  /** The stored result of this event id, or undefined when the id is new. */
  get<Result>(eventId: string): Result | undefined {
    return this.results.get(eventId) as Result | undefined;
  }

  save(eventId: string, result: unknown): void {
    this.results.set(eventId, result);
  }

  get size(): number {
    return this.results.size;
  }
}
