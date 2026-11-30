import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('failures', () => {
  it('propagates handler error and allows retry', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('boom');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('handles synchronous throws too', async () => {
    const h = vi.fn().mockImplementationOnce(() => {
      throw new Error('sync');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('sync');
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate never succeeds if the in-flight handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn().mockImplementationOnce(
      () => new Promise<void>((_, rej) => { fail = rej; }),
    );
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail(new Error('boom'));
    await expect(first).rejects.toThrow('boom');
    await expect(second).rejects.toThrow('boom');
    expect(h).toHaveBeenCalledTimes(1);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate waits for success then reports duplicate', async () => {
    let done!: () => void;
    const h = vi.fn().mockImplementationOnce(
      () => new Promise<void>((res) => { done = res; }),
    );
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    done();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });
});
