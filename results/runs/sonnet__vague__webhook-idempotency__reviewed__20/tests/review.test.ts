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

  it('passes the event to the handler', async () => {
    const h = vi.fn();
    const ev = { id: 'a', payload: { x: 1 } };
    await createProcessor(h)(ev);
    expect(h).toHaveBeenCalledWith(ev);
  });

  it('sequential repeat is duplicate and handler runs once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are independent', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('processors do not share state', async () => {
    const h = vi.fn();
    await createProcessor(h)({ id: 'a' });
    expect(await createProcessor(h)({ id: 'a' })).toBe('processed');
  });

  it('works with sync handlers', async () => {
    const p = createProcessor(() => {});
    expect(await p({ id: 'a' })).toBe('processed');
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

  it('failed event can be retried and then processed', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent same-id: handler runs once, one processed, rest duplicate', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    const r3 = p({ id: 'a' });
    d.resolve();
    const res = await Promise.all([r1, r2, r3]);
    expect(h).toHaveBeenCalledTimes(1);
    expect(res.filter(r => r === 'processed')).toHaveLength(1);
    expect(res.filter(r => r === 'duplicate')).toHaveLength(2);
  });

  it('concurrent duplicate does not answer before handler finishes', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    p({ id: 'a' });
    let settled = false;
    const r2 = p({ id: 'a' }).then(v => { settled = true; return v; });
    await new Promise(r => setTimeout(r, 10));
    expect(settled).toBe(false);
    d.resolve();
    expect(await r2).toBe('duplicate');
  });

  it('concurrent duplicate never gets success when no handler succeeded', async () => {
    const d = deferred();
    let n = 0;
    const h = vi.fn(() => (n++ === 0 ? d.promise : Promise.reject(new Error('second fail'))));
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).then(v => ({ v }), e => ({ e }));
    const r2 = p({ id: 'a' }).then(v => ({ v }), e => ({ e }));
    d.reject(new Error('first fail'));
    const [a, b] = await Promise.all([r1, r2]);
    expect(a).toHaveProperty('e');
    expect(b).toHaveProperty('e');
  });

  it('after concurrent failure, event can still be processed later', async () => {
    const d = deferred();
    let n = 0;
    const h = vi.fn(() => (n++ === 0 ? d.promise : Promise.resolve()));
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).catch(() => 'err');
    d.reject(new Error('x'));
    expect(await r1).toBe('err');
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent failure: waiters retry, exactly one processed, handler runs twice', async () => {
    const d = deferred();
    let n = 0;
    const h = vi.fn(() => (n++ === 0 ? d.promise : Promise.resolve()));
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).then(v => v, () => 'err');
    const r2 = p({ id: 'a' }).then(v => v, () => 'err');
    const r3 = p({ id: 'a' }).then(v => v, () => 'err');
    d.reject(new Error('x'));
    const res = await Promise.all([r1, r2, r3]);
    expect(res[0]).toBe('err');
    expect(res.filter(r => r === 'processed')).toHaveLength(1);
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('different ids do not block each other', async () => {
    const d = deferred();
    const h = vi.fn((e: { id: string }) => (e.id === 'a' ? d.promise : undefined));
    const p = createProcessor(h);
    const ra = p({ id: 'a' });
    expect(await p({ id: 'b' })).toBe('processed');
    d.resolve();
    await ra;
  });
});
