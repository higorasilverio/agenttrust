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
  /** Results of successful runs, by event id. Kept for the lifetime of the processor. */
  private readonly results = new Map<string, { value: R }>();
  /** The handler run in progress, by event id. */
  private readonly running = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  async process(event: WebhookEvent): Promise<R> {
    const id: unknown = event?.id;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    for (;;) {
      const done = this.results.get(id);
      if (done) return done.value;

      const current = this.running.get(id);
      if (!current) return this.run(id, event);

      // Another delivery's failure is not ours: wait, then look again.
      await current.catch(() => {});
    }
  }

  private run(id: string, event: WebhookEvent): Promise<R> {
    // The async wrapper turns a synchronous throw from the handler into a rejection.
    const run = (async () => this.handler(event))().then(
      (value) => {
        this.results.set(id, { value });
        this.running.delete(id);
        return value;
      },
      (error: unknown) => {
        this.running.delete(id);
        throw error;
      },
    );
    this.running.set(id, run);
    return run;
  }
}
