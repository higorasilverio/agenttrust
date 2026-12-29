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
  /** Successful results by event id. Wrapped so that an `undefined` result still counts as done. */
  private readonly results = new Map<string, { value: R }>();
  /** The one handler run in progress per event id. */
  private readonly running = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  async process(event: WebhookEvent): Promise<R> {
    const { id } = event;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    // Wait while another delivery is running the handler for this id. Its failure is not ours:
    // if it leaves no result, the first waiter to resume starts its own run and the rest wait on that.
    for (;;) {
      const done = this.results.get(id);
      if (done) return done.value;
      const current = this.running.get(id);
      if (!current) break;
      await current.catch(() => {});
    }

    // Calling the handler from `then` turns a synchronous throw into a rejection, and guarantees
    // that the cleanup below happens after `running.set`.
    const run = Promise.resolve()
      .then(() => this.handler(event))
      .then((value) => {
        this.results.set(id, { value });
        return value;
      })
      .finally(() => this.running.delete(id));
    this.running.set(id, run);
    return run;
  }
}
