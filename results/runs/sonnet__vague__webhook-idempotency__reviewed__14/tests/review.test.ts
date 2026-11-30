import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('createProcessor', () => {
  it('processes a new event and calls handler with it', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const ev = { id: 'a', payload: { x: 1 } };
    expect(await p(ev)).toBe('processed');
    expect(h).toHaveBeenCalledWith(ev);
  });

  it('returns duplicate for an already handled id without rerunning handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('duplicate id with a different payload is still a duplicate', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a', payload: 1 });
    expect(await p({ id: 'a', payload: 2 })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are handled independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('works with async handlers', async () => {
    const h = vi.fn(async () => { await new Promise((r) => setTimeout(r, 5)); });
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('propagates async handler error to the caller', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('propagates sync handler error to the caller as rejection', async () => {
    const err = new Error('sync boom');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('allows retry after failure (handler runs again, then processed)', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('fail'); });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('fail');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('concurrent same-id events run handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    d.resolve();
    expect((await Promise.all([r1, r2])).sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when the running handler fails', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const s1 = p({ id: 'a' }).then((v) => v, (e) => e);
    const s2 = p({ id: 'a' }).then((v) => v, (e) => e);
    d.reject(new Error('fail'));
    for (const r of await Promise.all([s1, s2])) expect(r).toBeInstanceOf(Error);
  });

  it('after concurrent failure, a later retry is processed', async () => {
    const d = deferred();
    let first = true;
    const h = vi.fn(() => { if (first) { first = false; return d.promise; } });
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).catch((e) => e);
    const r2 = p({ id: 'a' }).catch((e) => e);
    d.reject(new Error('fail'));
    await Promise.all([r1, r2]);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });
});
