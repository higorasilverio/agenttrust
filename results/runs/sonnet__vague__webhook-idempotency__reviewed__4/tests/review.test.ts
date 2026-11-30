import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('webhook idempotency', () => {
  it('first event is processed and handler called with event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const ev = { id: 'a', payload: { x: 1 } };
    expect(await p(ev)).toBe('processed');
    expect(h).toHaveBeenCalledWith(ev);
  });

  it('sequential repeat is duplicate; handler runs once', async () => {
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

  it('async handler is awaited before answering', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    let settled = false;
    const r = p({ id: 'a' }).then((v) => { settled = true; return v; });
    await tick();
    expect(settled).toBe(false);
    d.resolve();
    expect(await r).toBe('processed');
  });

  it('async handler rejection propagates the same error', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('sync handler throw propagates as rejection', async () => {
    const err = new Error('sync');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('failed event can be retried and then processed, then duplicate', async () => {
    let fail = true;
    const h = vi.fn(async () => { if (fail) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    fail = false;
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent duplicates: handler runs once, one processed, rest duplicate', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    const c = p({ id: 'a' });
    await tick();
    d.resolve();
    const res = (await Promise.all([a, b, c])).sort();
    expect(res).toEqual(['duplicate', 'duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate gets no answer while first handler is still pending', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    p({ id: 'a' });
    let settled = false;
    p({ id: 'a' }).then(() => { settled = true; });
    await tick();
    expect(settled).toBe(false);
    d.resolve();
  });

  it('concurrent duplicate never succeeds when no handler call succeeded', async () => {
    const d = deferred();
    let calls = 0;
    const p = createProcessor(async () => {
      calls++;
      if (calls === 1) return d.promise;
      throw new Error('later fails');
    });
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    d.reject(new Error('first fails'));
    const rs = await Promise.allSettled([a, b]);
    for (const r of rs) expect(r.status).toBe('rejected');
  });

  it('after concurrent failure, event is successfully handled exactly once', async () => {
    const d = deferred();
    let calls = 0, successes = 0;
    const p = createProcessor(async () => {
      if (++calls === 1) return d.promise;
      successes++;
    });
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    d.reject(new Error('first fails'));
    const rs = await Promise.allSettled([a, b]);
    expect(rs[0].status).toBe('rejected');
    expect(successes).toBe(1);
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('failing event does not block other ids', async () => {
    const p = createProcessor((e) => { if (e.id === 'bad') throw new Error('x'); });
    await expect(p({ id: 'bad' })).rejects.toThrow();
    expect(await p({ id: 'good' })).toBe('processed');
  });

  it('empty-string id is still deduplicated', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: '' });
    expect(await p({ id: '' })).toBe('duplicate');
  });

  it('sync handler returning undefined is processed', async () => {
    const p = createProcessor(() => undefined);
    expect(await p({ id: 'a' })).toBe('processed');
  });
});
