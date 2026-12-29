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

    // Wait while another delivery runs the handler for this id. Its failure is not ours:
    // if it fails, one waiter starts its own run and the rest wait on that one.
    let current: Promise<R> | undefined;
    while ((current = this.running.get(id))) {
      await current.catch(() => {});
    }
    if (this.results.has(id)) {
      return this.results.get(id) as R;
    }

    // Deferred with then(), so the run is registered before the handler is called.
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
