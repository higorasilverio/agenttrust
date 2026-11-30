import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('webhook idempotency', () => {
  it('processes a new event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate on sequential repeat without running handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('treats different ids independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('same id with different payload is still a duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a', payload: 1 });
    expect(await p({ id: 'a', payload: 2 })).toBe('duplicate');
  });

  it('awaits async handler before answering', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    let settled = false;
    const r = p({ id: 'a' }).then((x) => { settled = true; return x; });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    d.resolve();
    expect(await r).toBe('processed');
  });

  it('propagates async handler error', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('propagates sync handler error', async () => {
    const err = new Error('sync');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('allows retry after failure and then marks duplicate', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent same-id calls run handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    const c = p({ id: 'a' });
    d.resolve();
    const res = (await Promise.all([a, b, c])).sort();
    expect(h).toHaveBeenCalledTimes(1);
    expect(res).toEqual(['duplicate', 'duplicate', 'processed']);
  });

  it('concurrent duplicate never gets success while first attempt is failing', async () => {
    const d = deferred();
    const err = new Error('fail');
    const h = vi.fn().mockImplementationOnce(() => d.promise).mockRejectedValue(err);
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    d.reject(err);
    const rs = await Promise.allSettled([a, b]);
    for (const r of rs) expect(r.status).toBe('rejected');
  });

  it('after concurrent failure, event is handled successfully at most once overall', async () => {
    const d = deferred();
    let calls = 0;
    const h = vi.fn(async () => { if (calls++ === 0) await d.promise; });
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    d.reject(new Error('x'));
    const rs = await Promise.allSettled([a, b]);
    const successes = rs.filter((r) => r.status === 'fulfilled' && r.value === 'processed').length;
    expect(successes).toBeLessThanOrEqual(1);
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('different ids run concurrently', async () => {
    const d = deferred();
    const started: string[] = [];
    const p = createProcessor(async (e) => { started.push(e.id); await d.promise; });
    const a = p({ id: 'a' });
    const b = p({ id: 'b' });
    await new Promise((r) => setTimeout(r, 5));
    expect(started.sort()).toEqual(['a', 'b']);
    d.resolve();
    await Promise.all([a, b]);
  });

  it('processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });
});
