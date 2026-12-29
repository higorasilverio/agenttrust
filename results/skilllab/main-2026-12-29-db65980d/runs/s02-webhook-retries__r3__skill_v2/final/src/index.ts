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
  /** Running and successful calls by event id. Failed calls are removed. */
  private readonly calls = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  /** Handles one delivery. Repeated deliveries of the same event id do not run the handler side by side. */
  process(event: WebhookEvent): Promise<R> {
    const id: unknown = event?.id;
    if (typeof id !== 'string' || id === '') {
      return Promise.reject(new TypeError('event.id must be a non-empty string'));
    }

    const existing = this.calls.get(id);
    if (existing) return existing;

    // Deferred so the call is registered before the handler runs; also turns a synchronous throw into a rejection.
    const call = Promise.resolve().then(() => this.handler(event));
    this.calls.set(id, call);
    // Attached before any caller's handlers, so a delivery made after a failure starts fresh.
    call.catch(() => this.calls.delete(id));
    return call;
  }
}
