import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('createProcessor', () => {
  it('processes first event and reports duplicates without rerunning', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates async handler error and allows retry', async () => {
    const err = new Error('boom');
    const h = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates sync handler error and allows retry', async () => {
    const err = new Error('sync');
    const h = vi.fn().mockImplementationOnce(() => { throw err; });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toBe(err);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent duplicate does not report success while handler is in flight', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    let secondDone = false;
    void second.then(() => { secondDone = true; });
    await Promise.resolve();
    expect(secondDone).toBe(false);
    release();
    expect(await first).toBe('processed');
    expect(await second).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate receives the error when the in-flight handler fails', async () => {
    const err = new Error('boom');
    let fail!: () => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => { fail = () => rej(err); }));
    const p = createProcessor(h);
    const first = p({ id: 'a' });
    const second = p({ id: 'a' });
    fail();
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
  });
});
