import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes a new event and then reports a duplicate', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks different ids independently', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates handler errors (sync and async) and allows a retry', async () => {
    const handler = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockImplementationOnce(() => {
        throw new Error('sync boom');
      })
      .mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    await expect(p({ id: 'a' })).rejects.toThrow('sync boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(3);
  });

  it('runs the handler once for concurrent deliveries and waits for the outcome', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    let secondSettled = false;
    const second = p({ id: 'a' }).finally(() => (secondSettled = true));
    await Promise.resolve();
    expect(secondSettled).toBe(false);
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('never reports success to a concurrent duplicate when the handler fails', async () => {
    let fail!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail(new Error('boom'));
    await expect(first).rejects.toThrow('boom');
    await expect(second).rejects.toThrow('boom');
    handler.mockResolvedValueOnce(undefined);
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
