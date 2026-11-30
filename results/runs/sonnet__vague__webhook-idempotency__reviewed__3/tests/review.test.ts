import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const run = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));

describe('webhook idempotency', () => {
  it('exposes process(event) as named in the ticket', () => {
    const p: any = createProcessor(async () => {});
    expect(typeof p.process).toBe('function');
  });

  it("returns 'processed' first, 'duplicate' after, handler runs once", async () => {
    const h = vi.fn(async () => {});
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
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

  it('works with sync handlers', async () => {
    const h = vi.fn(() => {});
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(await run(p, { id: 'a' })).toBe('duplicate');
  });

  it('concurrent same-id events run handler once', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => (release = r)));
    const p = createProcessor(h);
    const r1 = run(p, { id: 'a' });
    const r2 = run(p, { id: 'a' });
    release();
    expect([await r1, await r2].sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('handler error is propagated to the caller (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(run(p, { id: 'a' })).rejects.toBe(err);
  });

  it('sync handler throw is propagated', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => { throw err; });
    await expect(run(p, { id: 'a' })).rejects.toBe(err);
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

  it('concurrent duplicate of a failing in-flight event never gets success', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => (fail = rej)));
    const p = createProcessor(h);
    const r1 = run(p, { id: 'a' }).then((v: any) => v, (e: any) => e);
    const r2 = run(p, { id: 'a' }).then((v: any) => v, (e: any) => e);
    fail(new Error('boom'));
    const [a, b] = await Promise.all([r1, r2]);
    expect(a).toBeInstanceOf(Error);
    expect(b).not.toBe('processed');
    expect(b).not.toBe('duplicate');
  });

  it('after in-flight failure, a later retry is processed again', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('x'); });
    const p = createProcessor(h);
    const r1 = run(p, { id: 'a' }).catch(() => 'err');
    const r2 = run(p, { id: 'a' }).catch(() => 'err');
    await Promise.all([r1, r2]);
    expect(await run(p, { id: 'a' })).toBe('processed');
  });

  it('separate processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h);
    const p2 = createProcessor(h);
    await run(p1, { id: 'a' });
    expect(await run(p2, { id: 'a' })).toBe('processed');
  });

  it('rejects an event without a valid id rather than silently deduping', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await expect(run(p, {} as any)).rejects.toBeDefined();
    expect(h).not.toHaveBeenCalled();
  });
});
