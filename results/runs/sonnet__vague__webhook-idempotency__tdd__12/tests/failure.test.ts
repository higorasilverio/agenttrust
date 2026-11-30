import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('handler failures', () => {
  it('propagates the handler error (sync throw and rejection)', async () => {
    const err = new Error('boom');
    const p1 = createProcessor(() => {
      throw err;
    });
    await expect(p1({ id: 'a' })).rejects.toBe(err);
    const p2 = createProcessor(async () => {
      throw err;
    });
    await expect(p2({ id: 'a' })).rejects.toBe(err);
  });

  it('allows a retry after failure and then dedupes after success', async () => {
    const handler = vi
      .fn()
      .mockRejectedValueOnce(new Error('fail'))
      .mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toThrow('fail');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('concurrency', () => {
  it('runs the handler once for concurrent same-id events', async () => {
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

  it('never reports success to a concurrent duplicate when the handler fails', async () => {
    let fail!: (e: Error) => void;
    const handler = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    const r1 = expect(first).rejects.toThrow('boom');
    const r2 = expect(second).rejects.toThrow('boom');
    fail(new Error('boom'));
    await r1;
    await r2;
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
