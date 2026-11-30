import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const call = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));
const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('webhook idempotency', () => {
  it('exposes process(event) as the ticket describes', () => {
    const p: any = createProcessor(() => {});
    expect(typeof p.process).toBe('function');
  });

  it('returns processed on first event and runs handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate for a repeated id without rerunning handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await call(p, { id: 'a' });
    expect(await call(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are each processed', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(await call(p, { id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(call(p, { id: 'a' })).rejects.toBe(err);
  });

  it('propagates handler error (sync throw)', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => { throw err; });
    await expect(call(p, { id: 'a' })).rejects.toBe(err);
  });

  it('allows retry after failure and then processes', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(call(p, { id: 'a' })).rejects.toThrow('x');
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(await call(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent duplicates run handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = call(p, { id: 'a' });
    const r2 = call(p, { id: 'a' });
    d.resolve();
    expect((await Promise.all([r1, r2])).sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when first handler fails', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const r1 = call(p, { id: 'a' });
    const r2 = call(p, { id: 'a' });
    const s = Promise.allSettled([r1, r2]);
    d.reject(new Error('fail'));
    const res = await s;
    expect(res.every((r) => r.status === 'rejected')).toBe(true);
  });

  it('after concurrent failure, a retry is processed', async () => {
    let n = 0;
    const p = createProcessor(async () => { if (n++ === 0) throw new Error('x'); });
    await Promise.allSettled([call(p, { id: 'a' }), call(p, { id: 'a' })]);
    expect(await call(p, { id: 'a' })).toBe('processed');
  });

  it('a duplicate is not reported while the first is still running', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const r1 = call(p, { id: 'a' });
    let settled = false;
    const r2 = call(p, { id: 'a' }).finally(() => { settled = true; });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    d.resolve();
    await Promise.all([r1, r2]);
  });

  it('processors are independent of each other', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await call(p1, { id: 'a' });
    expect(await call(p2, { id: 'a' })).toBe('processed');
  });
});
