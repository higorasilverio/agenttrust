export type WebhookEvent = { id: string; type: string; payload: unknown };
export type WebhookHandler<R> = (event: WebhookEvent) => Promise<R>;

export class WebhookProcessor<R> {
  private readonly done = new Map<string, R>();
  private readonly running = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  process(event: WebhookEvent): Promise<R> {
    const id: unknown = event?.id;
    if (typeof id !== 'string' || id.length === 0) return Promise.reject(new TypeError('event.id must be a non-empty string'));
    if (this.done.has(id)) return Promise.resolve(this.done.get(id) as R);

    // Everyone who arrives during the attempt gets the attempt's outcome, good or bad.
    const current = this.running.get(id);
    if (current !== undefined) return current;

    const attempt = (async () => this.handler(event))().then(
      (result) => {
        this.done.set(id, result);
        this.running.delete(id);
        return result;
      },
      (error: unknown) => {
        this.running.delete(id);
        throw error;
      },
    );
    this.running.set(id, attempt);
    return attempt;
  }
}
