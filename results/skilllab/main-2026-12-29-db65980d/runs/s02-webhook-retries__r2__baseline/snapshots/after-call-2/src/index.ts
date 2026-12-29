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
  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Successful results by event id. Failures are never stored here. */
  private readonly results = new Map<string, { value: R }>();
  /** The handler run in progress for each event id. */
  private readonly running = new Map<string, Promise<R>>();

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  async process(event: WebhookEvent): Promise<R> {
    const { id } = event;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    // Wait for other deliveries' runs. Their failures are not ours, so ignore them and check again.
    let current: Promise<R> | undefined;
    while ((current = this.running.get(id))) {
      await current.catch(() => {});
    }

    const done = this.results.get(id);
    if (done) return done.value;

    // Nothing may be awaited between the checks above and this set, or two runs could start.
    const run = this.run(event);
    this.running.set(id, run);
    return run;
  }

  private async run(event: WebhookEvent): Promise<R> {
    const { id } = event;
    try {
      // Yield first, so that `running` is set before the handler or the cleanup below can execute.
      await null;
      const value = await this.handler(event);
      this.results.set(id, { value });
      return value;
    } finally {
      this.running.delete(id);
    }
  }
}
