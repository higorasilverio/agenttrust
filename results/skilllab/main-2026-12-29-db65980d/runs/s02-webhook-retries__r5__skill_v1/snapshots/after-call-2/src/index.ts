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
  /** One entry per event id: the run in progress, or the successful run whose result is kept. */
  private readonly runs = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  async process(event: WebhookEvent): Promise<R> {
    const id: unknown = event?.id;
    if (typeof id !== 'string' || id === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    // Wait on the current run. If it fails, look again: another waiting delivery may have started the next one.
    let current: Promise<R> | undefined;
    while ((current = this.runs.get(id))) {
      try {
        return await current;
      } catch {
        // That failure belongs to the delivery that started the run.
      }
    }

    // The handler starts in a microtask, so the run is registered before any handler code executes.
    const run = Promise.resolve().then(() => this.handler(event));
    this.runs.set(id, run);
    // Registered before any waiter, so a failed run is removed before the waiters look again.
    run.catch(() => this.runs.delete(id));
    return run;
  }
}
