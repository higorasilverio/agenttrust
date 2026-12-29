export type WebhookEvent = { id: string; type: string; payload: unknown };
export type WebhookHandler<R> = (event: WebhookEvent) => Promise<R>;

// Flawed: keeps the first promise for an id forever, so a failure is kept too and is never tried again.
export class WebhookProcessor<R> {
  private readonly seen = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  process(event: WebhookEvent): Promise<R> {
    if (typeof event.id !== 'string' || event.id.length === 0) return Promise.reject(new TypeError('event.id must be a non-empty string'));
    let attempt = this.seen.get(event.id);
    if (attempt === undefined) {
      attempt = this.handler(event);
      this.seen.set(event.id, attempt);
    }
    return attempt;
  }
}
