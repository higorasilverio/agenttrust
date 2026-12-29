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

  /** The running or successful handler call for each event id. Failed calls are removed. */
  private readonly runs = new Map<string, Promise<R>>();

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  process(event: WebhookEvent): Promise<R> {
    const id: unknown = event?.id;
    if (typeof id !== 'string' || id === '') {
      return Promise.reject(new TypeError('event.id must be a non-empty string'));
    }

    const current = this.runs.get(id);
    // If the call we waited on fails, try again: the first waiter starts a run, the rest join it.
    if (current) return current.catch(() => this.process(event));

    // The async wrapper turns a synchronous throw from the handler into a rejection.
    const run = (async () => this.handler(event))();
    this.runs.set(id, run);
    // Registered before any waiter's callback, so the failed run is gone when they retry.
    run.catch(() => this.runs.delete(id));
    return run;
  }
}
