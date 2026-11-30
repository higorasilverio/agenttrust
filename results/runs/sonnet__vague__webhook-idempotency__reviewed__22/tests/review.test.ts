import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const run = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));
const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

describe('webhook idempotency', () => {
  it('returns processed on first event and runs handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate for a repeat after success, handler not rerun', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await run(p, { id: 'a' });
    expect(await run(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are each processed', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(await run(p, { id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('duplicate is detected by id, ignoring payload', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await run(p, { id: 'a', payload: 1 });
    expect(await run(p, { id: 'a', payload: 2 })).toBe('duplicate');
  });

  it('handler receives the event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const e = { id: 'a', payload: { x: 1 } };
    await run(p, e);
    expect(h).toHaveBeenCalledWith(e);
  });

  it('async handler error is propagated (same error)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(run(p, { id: 'a' })).rejects.toBe(err);
  });

  it('sync handler throw is propagated to caller', async () => {
    const err = new Error('sync');
    const p = createProcessor(() => { throw err; });
    await expect(Promise.resolve().then(() => run(p, { id: 'a' }))).rejects.toBe(err);
  });

  it('failed event can be retried and then processed', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(run(p, { id: 'a' })).rejects.toThrow('x');
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(await run(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('failed event can be retried repeatedly until success', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ < 2) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(run(p, { id: 'a' })).rejects.toThrow();
    await expect(run(p, { id: 'a' })).rejects.toThrow();
    expect(await run(p, { id: 'a' })).toBe('processed');
  });

  it('concurrent same-id calls run handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = run(p, { id: 'a' });
    const r2 = run(p, { id: 'a' });
    d.resolve();
    expect((await Promise.all([r1, r2])).sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success while the first attempt is failing', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const r1 = run(p, { id: 'a' });
    const r2 = run(p, { id: 'a' });
    const settled = Promise.allSettled([r1, r2]);
    d.reject(new Error('fail'));
    const [a, b] = await settled;
    expect(a.status).toBe('rejected');
    expect(b.status).toBe('rejected');
  });

  it('after concurrent failure, a later retry is processed', async () => {
    const d = deferred();
    let first = true;
    const h = vi.fn(() => { if (first) { first = false; return d.promise; } });
    const p = createProcessor(h);
    const r = Promise.allSettled([run(p, { id: 'a' }), run(p, { id: 'a' })]);
    d.reject(new Error('fail'));
    await r;
    expect(await run(p, { id: 'a' })).toBe('processed');
  });

  it('different ids run concurrently without blocking each other', async () => {
    const d = deferred();
    const h = vi.fn((e: any) => (e.id === 'a' ? d.promise : undefined));
    const p = createProcessor(h);
    const ra = run(p, { id: 'a' });
    expect(await run(p, { id: 'b' })).toBe('processed');
    d.resolve();
    expect(await ra).toBe('processed');
  });

  it('separate processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await run(p1, { id: 'a' });
    expect(await run(p2, { id: 'a' })).toBe('processed');
  });
});
