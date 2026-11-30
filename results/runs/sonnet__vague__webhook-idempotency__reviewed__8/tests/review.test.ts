import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const tick = () => new Promise((r) => setTimeout(r, 5));

describe('createProcessor', () => {
  it('processes a new event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate for a repeated sequential event, handler runs once', async () => {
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

  it('works with async handlers', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('propagates async handler error', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('propagates sync handler error', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('failed event can be retried and then processed', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      if (n++ === 0) throw new Error('x');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent duplicates run handler once', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'a' }), p({ id: 'a' })]);
    expect(h).toHaveBeenCalledTimes(1);
    expect(r.filter((x) => x === 'processed')).toHaveLength(1);
    expect(r.filter((x) => x === 'duplicate')).toHaveLength(2);
  });

  it('concurrent duplicate never gets success when first handler fails', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => {
      await tick();
      throw err;
    });
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    for (const x of r) {
      expect(x.status).toBe('rejected');
      if (x.status === 'rejected') expect(x.reason).toBe(err);
    }
  });

  it('after concurrent failure, a later retry is processed', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      await tick();
      if (n++ === 0) throw new Error('x');
    });
    const p = createProcessor(h);
    await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent different ids do not block each other', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'b' })]);
    expect(r).toEqual(['processed', 'processed']);
  });

  it('separate processors have independent state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h);
    const p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });

  it('passes the event to the handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const e = { id: 'a', payload: { x: 1 } };
    await p(e);
    expect(h).toHaveBeenCalledWith(e);
  });
});
