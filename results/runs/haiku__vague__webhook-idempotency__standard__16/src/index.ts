export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the handler run for that id.
  // Entries are kept while the handler succeeds (so later redeliveries are
  // 'duplicate') and removed when it fails (so a redelivery runs it again).
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
      // Wait for the in-flight or completed run. If that run failed, this
      // rejects with the same error, so we never report success for it.
      await existing;
      return 'duplicate';
    }

    // new Promise runs the handler synchronously and turns sync throws into rejections.
    const run = new Promise<void>((resolve) => resolve(handler(event)));
    runs.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (err) {
      runs.delete(event.id);
      throw err;
    }
  };
}
