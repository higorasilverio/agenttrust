import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const tick = () => new Promise((r) => setTimeout(r, 5));

describe('createProcessor', () => {
  it('processes a new event and calls handler with it', async () => {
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

  it('duplicate is detected by id even if payload differs', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a', payload: 1 });
    expect(await p({ id: 'a', payload: 2 })).toBe('duplicate');
  });

  it('async handler is awaited before answering', async () => {
    let finished = false;
    const p = createProcessor(async () => {
      await tick();
      finished = true;
    });
    await p({ id: 'a' });
    expect(finished).toBe(true);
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

  it('failed event can be retried and then succeeds', async () => {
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

  it('concurrent same id: handler runs once, one processed, others duplicate', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'a' }), p({ id: 'a' })]);
    expect(h).toHaveBeenCalledTimes(1);
    expect([...r].sort()).toEqual(['duplicate', 'duplicate', 'processed']);
  });

  it('concurrent duplicate never gets success when handler fails', async () => {
    const h = vi.fn(async () => {
      await tick();
      throw new Error('fail');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    for (const x of r) expect(x.status).toBe('rejected');
  });

  it('after concurrent failure, a retry runs the handler again', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      await tick();
      if (n++ === 0) throw new Error('f');
    });
    const p = createProcessor(h);
    await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('concurrent callers of a failing event run the handler only once', async () => {
    const h = vi.fn(async () => {
      await tick();
      throw new Error('f');
    });
    const p = createProcessor(h);
    await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('separate processors do not share state', async () => {
    const h = vi.fn();
    await createProcessor(h)({ id: 'a' });
    expect(await createProcessor(h)({ id: 'a' })).toBe('processed');
  });
});
