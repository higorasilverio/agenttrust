export type WebhookEvent = { id: string; type: string; payload: unknown };
export type WebhookHandler<R> = (event: WebhookEvent) => Promise<R>;

export class WebhookProcessor<R> {
  private readonly done = new Map<string, R>();
  private readonly running = new Map<string, Promise<R>>();

  constructor(private readonly handler: WebhookHandler<R>) {}

  async process(event: WebhookEvent): Promise<R> {
    const id: unknown = event?.id;
    if (typeof id !== 'string' || id.length === 0) throw new TypeError('event.id must be a non-empty string');

    for (;;) {
      if (this.done.has(id)) return this.done.get(id) as R;
      const current = this.running.get(id);
      if (current === undefined) break;
      try {
        return await current;
      } catch {
        // The attempt we waited on failed. Look again: run the handler ourselves, or wait on whoever already did.
      }
    }

    const attempt = (async () => this.handler(event))();
    this.running.set(id, attempt);
    try {
      const result = await attempt;
      this.done.set(id, result);
      return result;
    } finally {
      if (this.running.get(id) === attempt) this.running.delete(id);
    }
  }
}
