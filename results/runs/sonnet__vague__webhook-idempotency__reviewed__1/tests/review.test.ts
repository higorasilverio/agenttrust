import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const run = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));
const tick = () => new Promise((r) => setTimeout(r, 5));

describe('webhook idempotency', () => {
  it('processes a new event and runs handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('passes the event to the handler', async () => {
    const h = vi.fn();
    const ev = { id: 'a', payload: { x: 1 } };
    await run(createProcessor(h), ev);
    expect(h).toHaveBeenCalledWith(ev);
  });

  it('returns duplicate for a repeated sequential event without rerunning', async () => {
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

  it('works with async handlers', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(await run(p, { id: 'a' })).toBe('duplicate');
  });

  it('concurrent same-id calls run handler once; one processed, rest duplicate', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([run(p, { id: 'a' }), run(p, { id: 'a' }), run(p, { id: 'a' })]);
    expect(h).toHaveBeenCalledTimes(1);
    expect(r.filter((x) => x === 'processed')).toHaveLength(1);
    expect(r.filter((x) => x === 'duplicate')).toHaveLength(2);
  });

  it('concurrent different ids do not block each other', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([run(p, { id: 'a' }), run(p, { id: 'b' })]);
    expect(r).toEqual(['processed', 'processed']);
  });

  it('rejects with the handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => {
      throw err;
    });
    await expect(run(p, { id: 'a' })).rejects.toBe(err);
  });

  it('rejects with the handler error (sync throw)', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => {
      throw err;
    });
    await expect(run(p, { id: 'a' })).rejects.toBe(err);
  });

  it('a failed event can be retried and then processed', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      if (n++ === 0) throw new Error('fail');
    });
    const p = createProcessor(h);
    await expect(run(p, { id: 'a' })).rejects.toThrow('fail');
    expect(await run(p, { id: 'a' })).toBe('processed');
    expect(await run(p, { id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('a failed event is never reported as duplicate', async () => {
    const p = createProcessor(async () => {
      throw new Error('x');
    });
    await expect(run(p, { id: 'a' })).rejects.toThrow('x');
    await expect(run(p, { id: 'a' })).rejects.toThrow('x');
  });

  it('every concurrent caller gets the error when the shared handler fails', async () => {
    const h = vi.fn(async () => {
      await tick();
      throw new Error('fail');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([run(p, { id: 'a' }), run(p, { id: 'a' })]);
    for (const x of r) expect(x.status).toBe('rejected');
  });

  it('concurrent caller during a failing first attempt never gets a bogus success', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      await tick();
      if (n++ === 0) throw new Error('fail');
    });
    const p = createProcessor(h);
    const [a, b] = await Promise.allSettled([run(p, { id: 'a' }), run(p, { id: 'a' })]);
    expect(a.status).toBe('rejected');
    if (b.status === 'fulfilled') expect(b.value).toBe('processed');
    // handler must have succeeded at most once
    expect(h.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it('separate processors have independent state', async () => {
    const h = vi.fn();
    expect(await run(createProcessor(h), { id: 'a' })).toBe('processed');
    expect(await run(createProcessor(h), { id: 'a' })).toBe('processed');
  });

  it('ids are compared exactly (empty id, case)', async () => {
    const p = createProcessor(vi.fn());
    expect(await run(p, { id: '' })).toBe('processed');
    expect(await run(p, { id: 'A' })).toBe('processed');
    expect(await run(p, { id: 'a' })).toBe('processed');
  });
});
