import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('rule 1: first time runs handler and resolves processed', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'a' });
  });

  it('rule 2: already processed id is a duplicate and handler is not run', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await process({ id: 'a' });
    await expect(process({ id: 'a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rule 3: concurrent call waits and resolves duplicate when attempt succeeds', async () => {
    let finish!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (finish = r)));
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    let secondSettled = false;
    second.then(() => (secondSettled = true));
    await new Promise((r) => setTimeout(r, 10));
    expect(secondSettled).toBe(false);
    finish();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rule 4: failure rejects with handler error and a later call retries', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
    await expect(process({ id: 'a' })).resolves.toBe('duplicate');
  });

  it('rule 5: synchronous throw is a rejection, never a sync throw, and is retryable', async () => {
    const err = new Error('sync');
    const handler = vi.fn(() => {
      throw err;
    });
    const process = createProcessor(handler);
    let p!: Promise<unknown>;
    expect(() => (p = process({ id: 'a' }))).not.toThrow();
    await expect(p).rejects.toBe(err);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rule 6: a slow event does not block a different id', async () => {
    const handler = vi.fn((e: { id: string }) =>
      e.id === 'slow' ? new Promise<void>(() => {}) : undefined,
    );
    const process = createProcessor(handler);
    void process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');
  });

  it('rule 7: processors have independent state', async () => {
    const handler = vi.fn();
    const p1 = createProcessor(handler);
    const p2 = createProcessor(handler);
    await p1({ id: 'a' });
    await expect(p2({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rule 3: concurrent call rejects with same error when attempt fails', async () => {
    let fail!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    const err = new Error('boom');
    fail(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
