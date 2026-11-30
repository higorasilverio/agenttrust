import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs the handler once per id and reports duplicates', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates an async handler error and allows a retry', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('propagates a synchronous handler throw and allows a retry', async () => {
    const err = new Error('sync');
    const handler = vi.fn().mockImplementationOnce(() => { throw err; });
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate waits for the in-flight handler and never gets a false success', async () => {
    const err = new Error('boom');
    let fail!: (e: Error) => void;
    const handler = vi.fn().mockImplementationOnce(
      () => new Promise<void>((_, rej) => { fail = rej; }),
    );
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate reports duplicate once the in-flight handler succeeds', async () => {
    let done!: () => void;
    const handler = vi.fn().mockImplementation(() => new Promise<void>((r) => { done = r; }));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    done();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
