import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const call = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('API shape', () => {
  it('exposes process(event) on the processor', async () => {
    const p: any = createProcessor(async () => {});
    expect(typeof p.process).toBe('function');
    expect(await p.process({ id: 'a' })).toBe('processed');
  });
});

describe('basic idempotency', () => {
  it('processes first, duplicate second, handler runs once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(await call(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('different ids are independent', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(await call(p, { id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('passes the event to the handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const e = { id: 'a', payload: { x: 1 } };
    await call(p, e);
    expect(h).toHaveBeenCalledWith(e);
  });
  it('separate processors do not share state', async () => {
    const h = vi.fn();
    await call(createProcessor(h), { id: 'a' });
    expect(await call(createProcessor(h), { id: 'a' })).toBe('processed');
  });
  it('works with sync handlers', async () => {
    const p = createProcessor(() => {});
    expect(await call(p, { id: 'a' })).toBe('processed');
  });
});

describe('failures', () => {
  it('rejects with the handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => {
      throw err;
    });
    await expect(call(p, { id: 'a' })).rejects.toBe(err);
  });
  it('rejects with the handler error (sync throw)', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => {
      throw err;
    });
    await expect(call(p, { id: 'a' })).rejects.toBe(err);
  });
  it('retry after failure runs the handler again and succeeds', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      if (n++ === 0) throw new Error('x');
    });
    const p = createProcessor(h);
    await expect(call(p, { id: 'a' })).rejects.toThrow('x');
    expect(await call(p, { id: 'a' })).toBe('processed');
    expect(await call(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('failure of one id does not affect another', async () => {
    const p = createProcessor(async (e) => {
      if (e.id === 'bad') throw new Error('x');
    });
    await expect(call(p, { id: 'bad' })).rejects.toThrow();
    expect(await call(p, { id: 'ok' })).toBe('processed');
  });
});

describe('concurrency', () => {
  it('concurrent same-id calls run handler once; others get duplicate', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([call(p, { id: 'a' }), call(p, { id: 'a' }), call(p, { id: 'a' })]);
    expect(h).toHaveBeenCalledTimes(1);
    expect(r.filter((x) => x === 'processed')).toHaveLength(1);
    expect(r.filter((x) => x === 'duplicate')).toHaveLength(2);
  });
  it('concurrent caller never gets success unless a handler run succeeded', async () => {
    let succeeded = 0;
    let n = 0;
    const p = createProcessor(async () => {
      await tick();
      if (n++ === 0) throw new Error('first');
      succeeded++;
    });
    const r = await Promise.allSettled([call(p, { id: 'a' }), call(p, { id: 'a' })]);
    expect(r[0].status).toBe('rejected');
    const ok = r.filter((x) => x.status === 'fulfilled');
    if (ok.length) expect(succeeded).toBeGreaterThan(0);
  });
  it('concurrent different ids run in parallel', async () => {
    let active = 0;
    let max = 0;
    const p = createProcessor(async () => {
      active++;
      max = Math.max(max, active);
      await tick();
      active--;
    });
    await Promise.all([call(p, { id: 'a' }), call(p, { id: 'b' })]);
    expect(max).toBe(2);
  });
  it('after a failure, concurrent callers lead to exactly one successful run', async () => {
    let n = 0;
    let ok = 0;
    const p = createProcessor(async () => {
      await tick();
      if (n++ === 0) throw new Error('f');
      ok++;
    });
    const r = await Promise.allSettled([1, 2, 3, 4].map(() => call(p, { id: 'a' })));
    expect(ok).toBe(1);
    expect(r.filter((x) => x.status === 'fulfilled' && x.value === 'processed')).toHaveLength(1);
  });
});
