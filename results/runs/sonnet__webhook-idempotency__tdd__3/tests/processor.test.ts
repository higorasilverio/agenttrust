import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('rule 1: runs handler first time and resolves processed', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    const event = { id: 'a', payload: 1 };
    await expect(process(event)).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(event);
  });

  it('rule 2: already processed id resolves duplicate without running handler', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await process({ id: 'a' });
    await expect(process({ id: 'a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rule 3: concurrent call waits and resolves duplicate on success', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const process = createProcessor(handler);
    const p1 = process({ id: 'a' });
    const p2 = process({ id: 'a' });
    release();
    await expect(p1).resolves.toBe('processed');
    await expect(p2).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rule 3: concurrent call rejects with same error on failure', async () => {
    let fail!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const process = createProcessor(handler);
    const p1 = process({ id: 'a' });
    const p2 = process({ id: 'a' });
    const err = new Error('boom');
    fail(err);
    await expect(p1).rejects.toBe(err);
    await expect(p2).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rule 4: failure rejects and a later call runs the handler again', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rule 5: synchronous throw becomes a rejection, never a sync throw', async () => {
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

  it('rule 7: each processor has its own state', async () => {
    const handler = vi.fn();
    const p1 = createProcessor(handler);
    const p2 = createProcessor(handler);
    await p1({ id: 'a' });
    await expect(p2({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});
