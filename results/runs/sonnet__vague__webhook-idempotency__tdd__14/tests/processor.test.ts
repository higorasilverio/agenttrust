import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('runs handler once per id and reports duplicate', async () => {
    const handler = vi.fn();
    const p = createProcessor(handler);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rethrows async handler error and allows a retry', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('rethrows sync handler error and allows a retry', async () => {
    const err = new Error('sync boom');
    const handler = vi.fn().mockImplementationOnce(() => {
      throw err;
    });
    const p = createProcessor(handler);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate waits for the in-flight handler and does not run it twice', async () => {
    let release!: () => void;
    const handler = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    let secondDone = false;
    const second = p({ id: 'a' }).then((r) => {
      secondDone = true;
      return r;
    });
    await new Promise((r) => setTimeout(r, 10));
    expect(secondDone).toBe(false);
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never succeeds when the in-flight handler fails', async () => {
    const err = new Error('boom');
    let fail!: () => void;
    const handler = vi
      .fn()
      .mockImplementationOnce(() => new Promise<void>((_, rej) => (fail = () => rej(err))));
    const p = createProcessor(handler);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail();
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
