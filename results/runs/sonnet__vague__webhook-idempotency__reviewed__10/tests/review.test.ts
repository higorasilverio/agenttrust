import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const call = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));
const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('webhook idempotency', () => {
  it('exposes process(event) as named in the ticket', () => {
    const p: any = createProcessor(() => {});
    expect(typeof p.process).toBe('function');
  });

  it('first event returns processed and runs handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('sequential repeat returns duplicate without rerunning handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await call(p, { id: 'a' });
    expect(await call(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are processed independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(await call(p, { id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('works with async handlers', async () => {
    const p = createProcessor(async () => { await new Promise(r => setTimeout(r, 5)); });
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(await call(p, { id: 'a' })).toBe('duplicate');
  });

  it('sync handler throwing rejects with the same error', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => { throw err; });
    await expect(call(p, { id: 'a' })).rejects.toBe(err);
  });

  it('async handler failing rejects with the same error', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(call(p, { id: 'a' })).rejects.toBe(err);
  });

  it('failed event can be retried and then processed', async () => {
    let fail = true;
    const h = vi.fn(() => { if (fail) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(call(p, { id: 'a' })).rejects.toThrow('x');
    fail = false;
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
    expect(await call(p, { id: 'a' })).toBe('duplicate');
  });

  it('concurrent same-id calls run handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = call(p, { id: 'a' });
    const r2 = call(p, { id: 'a' });
    d.resolve();
    expect((await Promise.all([r1, r2])).sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when original fails', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const r1 = call(p, { id: 'a' }).then((v: any) => ({ v }), (e: any) => ({ e }));
    const r2 = call(p, { id: 'a' }).then((v: any) => ({ v }), (e: any) => ({ e }));
    d.reject(new Error('fail'));
    const [a, b] = await Promise.all([r1, r2]);
    expect(a).toHaveProperty('e');
    expect(b).toHaveProperty('e');
  });

  it('after a concurrent failure the event can still be processed', async () => {
    let fail = true;
    const d = deferred();
    const p = createProcessor(() => (fail ? d.promise : undefined));
    const r1 = call(p, { id: 'a' }).catch(() => 'err');
    const r2 = call(p, { id: 'a' }).catch(() => 'err');
    d.reject(new Error('fail'));
    await Promise.all([r1, r2]);
    fail = false;
    expect(await call(p, { id: 'a' })).toBe('processed');
  });

  it('separate processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await call(p1, { id: 'a' });
    expect(await call(p2, { id: 'a' })).toBe('processed');
  });

  it('handler receives the event', async () => {
    const h = vi.fn();
    const ev = { id: 'a', payload: { n: 1 } };
    await call(createProcessor(h), ev);
    expect(h).toHaveBeenCalledWith(ev);
  });
});
