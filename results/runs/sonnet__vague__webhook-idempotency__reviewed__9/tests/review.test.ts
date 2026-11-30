import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('webhook idempotency', () => {
  it('processes first event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('second sequential delivery is duplicate, handler once', async () => {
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
  it('passes the event to the handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const e = { id: 'a', payload: { x: 1 } };
    await p(e);
    expect(h).toHaveBeenCalledWith(e);
  });
  it('processors have separate state', async () => {
    const h = vi.fn();
    await createProcessor(h)({ id: 'a' });
    expect(await createProcessor(h)({ id: 'a' })).toBe('processed');
  });
  it('rejects with the handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });
  it('rejects with the handler error (sync throw)', async () => {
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
  it('concurrent duplicate never gets a success answer when the first handler fails', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      await tick();
      if (n++ === 0) throw new Error('x');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(r[0].status).toBe('rejected');
    if (r[1].status === 'fulfilled') {
      expect(r[1].value).toBe('processed');
    }
  });
  it('concurrent calls whose handler always fails all reject', async () => {
    const h = vi.fn(async () => {
      await tick();
      throw new Error('x');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' }), p({ id: 'a' })]);
    expect(r.every((x) => x.status === 'rejected')).toBe(true);
  });
  it('failure of one id does not affect another', async () => {
    const p = createProcessor((e) => {
      if (e.id === 'bad') throw new Error('x');
    });
    await expect(p({ id: 'bad' })).rejects.toThrow();
    expect(await p({ id: 'good' })).toBe('processed');
    expect(await p({ id: 'good' })).toBe('duplicate');
  });
});
