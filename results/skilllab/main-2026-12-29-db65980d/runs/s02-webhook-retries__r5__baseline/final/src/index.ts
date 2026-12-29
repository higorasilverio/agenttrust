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

    // Wait for other deliveries' runs. Their failures are not ours: check again afterwards.
    let current: Promise<R> | undefined;
    while ((current = this.running.get(id))) {
      await current.catch(() => {});
    }
    if (this.results.has(id)) {
      return this.results.get(id) as R;
    }

    // Nothing is running and nothing succeeded, so this delivery runs the handler itself.
    // The handler is called in a later microtask, after the run has been registered.
    const run = Promise.resolve()
      .then(() => this.handler(event))
      .then((result) => {
        this.results.set(id, result);
        return result;
      })
      .finally(() => this.running.delete(id));
    this.running.set(id, run);
    return run;
  }
}
