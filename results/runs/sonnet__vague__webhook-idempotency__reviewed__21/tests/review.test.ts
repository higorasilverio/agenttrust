import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const run = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));
const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('API shape', () => {
  it('exposes process(event) on the returned processor', () => {
    const p: any = createProcessor(() => {});
    expect(typeof p.process).toBe('function');
  });
});

describe('createProcessor', () => {
  it("returns 'processed' and runs handler on first event", async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it("returns 'duplicate' and does not rerun handler for repeated id", async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await run(p, { id: 'a' });
    expect(await run(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('treats different ids independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(await run(p, { id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('duplicate ignores differing payload', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await run(p, { id: 'a', payload: 1 });
    expect(await run(p, { id: 'a', payload: 2 })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('supports async handlers', async () => {
    const h = vi.fn(async () => { await new Promise(r => setTimeout(r, 5)); });
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
  });

  it("rejects with the handler's error when handler throws (async)", async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(run(p, { id: 'a' })).rejects.toBe(err);
  });

  it("rejects with the handler's error when handler throws synchronously", async () => {
    const err = new Error('sync');
    const p = createProcessor(() => { throw err; });
    await expect(run(p, { id: 'a' })).rejects.toBe(err);
  });

  it('allows retry after failure, running handler again', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(run(p, { id: 'a' })).rejects.toThrow('x');
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
    expect(await run(p, { id: 'a' })).toBe('duplicate');
  });

  it('concurrent same-id calls run handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const a = run(p, { id: 'a' });
    const b = run(p, { id: 'a' });
    d.resolve();
    expect((await Promise.all([a, b])).sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when first handler fails', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const a = run(p, { id: 'a' });
    const b = run(p, { id: 'a' });
    const ra = a.then(() => 'ok', () => 'err');
    const rb = b.then((v: string) => v, () => 'err');
    d.reject(new Error('fail'));
    expect(await ra).toBe('err');
    expect(await rb).toBe('err');
  });

  it('after concurrent failure, a later retry is processed', async () => {
    const d = deferred();
    let first = true;
    const h = vi.fn(() => { if (first) { first = false; return d.promise; } });
    const p = createProcessor(h);
    const a = run(p, { id: 'a' }).catch(() => 'err');
    const b = run(p, { id: 'a' }).catch(() => 'err');
    d.reject(new Error('fail'));
    await Promise.all([a, b]);
    expect(await run(p, { id: 'a' })).toBe('processed');
  });

  it('concurrent different ids do not block each other', async () => {
    const d = deferred();
    const h = vi.fn((e: any) => (e.id === 'a' ? d.promise : undefined));
    const p = createProcessor(h);
    const a = run(p, { id: 'a' });
    expect(await run(p, { id: 'b' })).toBe('processed');
    d.resolve();
    await a;
  });

  it('separate processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await run(p1, { id: 'a' });
    expect(await run(p2, { id: 'a' })).toBe('processed');
  });
});
