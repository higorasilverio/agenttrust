export type WebhookEvent = {
  /** Unique id of the event. The provider sends the same id again for a repeated delivery. */
  id: string;
  /** Event name, for example "invoice.paid". */
  type: string;
  payload: unknown;
};

/** Does the real work for one event. Resolves with the result, rejects when the work fails. */
export type WebhookHandler<R> = (event: WebhookEvent) => Promise<R>;

export class WebhookProcessor<R> {
  /** Results of successful runs, by event id. Kept for the life of the processor. */
  private readonly results = new Map<string, R>();
  /** The handler run currently in progress, by event id. */
  private readonly running = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  async process(event: WebhookEvent): Promise<R> {
    const id: unknown = event?.id;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    // Wait on other deliveries' runs. Their failures are not ours: check again, then run ourselves.
    for (let other = this.running.get(id); other; other = this.running.get(id)) {
      try {
        return await other;
      } catch {
        // The delivery that started that run reports the error.
      }
    }
    if (this.results.has(id)) return this.results.get(id) as R;

    // Deferred call, so the run is registered before the handler executes.
    const run = Promise.resolve().then(() => this.handler(event));
    this.running.set(id, run);
    try {
      const result = await run;
      this.results.set(id, result);
      return result;
    } finally {
      this.running.delete(id);
    }
  }
}
