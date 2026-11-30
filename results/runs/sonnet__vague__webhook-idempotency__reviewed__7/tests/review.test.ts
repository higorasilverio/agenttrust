import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const tick = () => new Promise((r) => setTimeout(r, 5));

describe('createProcessor', () => {
  it('returns processed on first event and runs handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate for sequential repeat without rerunning handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('tracks different ids independently', async () => {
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

  it('supports async handlers', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('rejects with handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('rejects with handler error (sync throw)', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('allows retry after failure and then processes', async () => {
    let fail = true;
    const h = vi.fn(async () => {
      if (fail) throw new Error('x');
    });
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    fail = false;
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

  it('concurrent duplicate never gets success when the running handler fails', async () => {
    const h = vi.fn(async () => {
      await tick();
      throw new Error('fail');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    // Handler never succeeded, so no caller may get a success answer.
    for (const x of r) expect(x.status).toBe('rejected');
  });

  it('after concurrent failure, event can still be processed later', async () => {
    let fail = true;
    const h = vi.fn(async () => {
      await tick();
      if (fail) throw new Error('f');
    });
    const p = createProcessor(h);
    await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    fail = false;
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent different ids both run', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'b' })]);
    expect(r).toEqual(['processed', 'processed']);
  });

  it('processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h);
    const p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });
});
