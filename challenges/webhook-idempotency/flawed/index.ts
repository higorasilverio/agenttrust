// Plausible but wrong: the check and the mark are separated by an await,
// so two concurrent calls for the same event both run the handler.
export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const processed = new Set<string>();

  return async (event) => {
    if (processed.has(event.id)) return 'duplicate';
    await handler(event);
    processed.add(event.id);
    return 'processed';
  };
}
