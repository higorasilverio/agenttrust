import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('createProcessor', () => {
  it('returns processed on first event and runs handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate for sequential repeat without re-running handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('handles different ids independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('passes the event to the handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const e = { id: 'a', payload: { x: 1 } };
    await p(e);
    expect(h).toHaveBeenCalledWith(e);
  });

  it('supports async handlers', async () => {
    const p = createProcessor(async () => { await new Promise((r) => setTimeout(r, 5)); });
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('rejects with the handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('rejects with the handler error (sync throw)', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('allows retry after failure and runs handler again', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('fail'); });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('fail');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent duplicates run handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    d.resolve();
    expect(await Promise.all([r1, r2])).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when original fails', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    const s = Promise.allSettled([r1, r2]);
    d.reject(new Error('boom'));
    const [a, b] = await s;
    expect(a.status).toBe('rejected');
    expect(b.status).toBe('rejected');
  });

  it('event concurrent with failing original can be retried afterwards', async () => {
    const d = deferred();
    let calls = 0;
    const p = createProcessor(() => { calls++; return calls === 1 ? d.promise : undefined; });
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    const s = Promise.allSettled([r1, r2]);
    d.reject(new Error('boom'));
    await s;
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });
});
