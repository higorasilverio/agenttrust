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
  /** Successful results by event id. Kept in memory for the life of this processor. */
  private readonly results = new Map<string, R>();
  /** The handler run in progress for each event id. */
  private readonly running = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  async process(event: WebhookEvent): Promise<R> {
    const { id } = event;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    // Wait for other deliveries' runs. Their failures are theirs, so check again afterwards.
    let current: Promise<R> | undefined;
    while ((current = this.running.get(id))) {
      await current.catch(() => {});
    }
    if (this.results.has(id)) {
      return this.results.get(id) as R;
    }

    // No await between the checks above and this set, so only one delivery can get here at a time.
    const run = this.run(id, event);
    this.running.set(id, run);
    return run;
  }

  private async run(id: string, event: WebhookEvent): Promise<R> {
    try {
      // Yield first, so that `running` is set before the handler is called.
      await undefined;
      const result = await this.handler(event);
      this.results.set(id, result);
      return result;
    } finally {
      this.running.delete(id);
    }
  }
}
