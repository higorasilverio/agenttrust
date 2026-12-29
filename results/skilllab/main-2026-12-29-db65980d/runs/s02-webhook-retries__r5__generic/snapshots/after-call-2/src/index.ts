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
  /** Results of successful runs, by event id. */
  private readonly results = new Map<string, R>();
  /** The handler run in progress, by event id. */
  private readonly running = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  async process(event: WebhookEvent): Promise<R> {
    const { id } = event;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    let current = this.running.get(id);
    while (current) {
      // Another delivery's failure is not ours: ignore it and check again.
      await current.catch(() => {});
      current = this.running.get(id);
    }
    if (this.results.has(id)) {
      return this.results.get(id) as R;
    }

    const run = this.run(event, id);
    this.running.set(id, run);
    return run;
  }

  private async run(event: WebhookEvent, id: string): Promise<R> {
    // Yield first, so that the run is registered before it can finish (the handler may throw synchronously).
    await null;
    try {
      const result = await this.handler(event);
      this.results.set(id, result);
      return result;
    } finally {
      this.running.delete(id);
    }
  }
}
