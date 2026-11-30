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

  it('returns duplicate for repeat and does not rerun handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are each processed', async () => {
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

  it('duplicate is detected by id, not payload', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a', payload: 1 });
    expect(await p({ id: 'a', payload: 2 })).toBe('duplicate');
  });

  it('async handler is awaited before processed', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    let settled = false;
    const r = p({ id: 'a' }).then((v) => { settled = true; return v; });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    d.resolve();
    expect(await r).toBe('processed');
  });

  it('async handler rejection reaches caller', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('sync handler throw reaches caller as the same error', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('failed event can be retried and then processed', async () => {
    let n = 0;
    const h = vi.fn(() => { if (n++ === 0) throw new Error('first'); });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('first');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('failure of one id does not affect others', async () => {
    const p = createProcessor((e) => { if (e.id === 'bad') throw new Error('x'); });
    await expect(p({ id: 'bad' })).rejects.toThrow('x');
    expect(await p({ id: 'good' })).toBe('processed');
  });

  it('concurrent same-id runs handler once; one processed, one duplicate', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    d.resolve();
    const res = await Promise.all([a, b]);
    expect(h).toHaveBeenCalledTimes(1);
    expect([...res].sort()).toEqual(['duplicate', 'processed']);
  });

  it('concurrent duplicate never gets success when handler fails', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const a = p({ id: 'a' }).then((v) => ({ v }), (e) => ({ e }));
    const b = p({ id: 'a' }).then((v) => ({ v }), (e) => ({ e }));
    d.reject(new Error('fail'));
    const [ra, rb] = await Promise.all([a, b]);
    expect(ra).toHaveProperty('e');
    expect(rb).not.toHaveProperty('v');
  });

  it('after a failed concurrent attempt, the event can be retried', async () => {
    const d = deferred();
    let first = true;
    const h = vi.fn(() => { if (first) { first = false; return d.promise; } });
    const p = createProcessor(h);
    const a = p({ id: 'a' }).catch(() => 'err');
    const b = p({ id: 'a' }).catch(() => 'err');
    d.reject(new Error('fail'));
    await Promise.all([a, b]);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('processors are independent', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h);
    const p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });
});
