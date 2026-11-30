import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('rule 1: first event runs handler and resolves processed', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await expect(process({ id: 'a', payload: 1 })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ id: 'a', payload: 1 });
  });

  it('rule 3: concurrent call waits and resolves duplicate on success', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    let secondSettled = false;
    second.then(() => (secondSettled = true));
    await Promise.resolve();
    await Promise.resolve();
    expect(secondSettled).toBe(false);
    release();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rule 3: concurrent call rejects with the same error on failure', async () => {
    let fail!: (e: unknown) => void;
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

  it('rule 4: failed handler rejects and a later call retries', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValueOnce(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
    await expect(process({ id: 'a' })).resolves.toBe('duplicate');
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

  it('rule 5: synchronous throw with concurrent caller rejects both', async () => {
    const err = new Error('sync');
    const process = createProcessor(() => {
      throw err;
    });
    const a = process({ id: 'a' });
    const b = process({ id: 'a' });
    await expect(a).rejects.toBe(err);
    await expect(b).rejects.toBe(err);
  });

  it('rule 6: different ids are independent; slow does not block', async () => {
    let release!: () => void;
    const handler = vi.fn((e: { id: string }) =>
      e.id === 'slow' ? new Promise<void>((r) => (release = r)) : undefined,
    );
    const process = createProcessor(handler);
    const slow = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');
    release();
    await expect(slow).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rule 7: each processor has its own state', async () => {
    const handler = vi.fn();
    const p1 = createProcessor(handler);
    const p2 = createProcessor(handler);
    await p1({ id: 'a' });
    await expect(p2({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rule 2: already processed event is a duplicate', async () => {
    const handler = vi.fn();
    const process = createProcessor(handler);
    await process({ id: 'a' });
    await expect(process({ id: 'a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
