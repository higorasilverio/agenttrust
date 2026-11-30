import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes first event and flags repeat as duplicate', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('tracks ids independently', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates handler errors (sync and async) and allows retry', async () => {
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

  it('concurrent duplicate runs handler once and reports duplicate', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when the in-flight handler fails', async () => {
    let fail!: (e: Error) => void;
    const handler = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((_, rej) => (fail = rej)))
      .mockResolvedValue(undefined);
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail(new Error('boom'));
    await expect(first).rejects.toThrow('boom');
    await expect(second).rejects.toThrow('boom');
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
