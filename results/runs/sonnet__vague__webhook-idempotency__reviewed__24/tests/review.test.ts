import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const tick = () => new Promise((r) => setTimeout(r, 5));

describe('createProcessor', () => {
  it('returns processed on first event and runs handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('returns duplicate on sequential repeat without rerunning', async () => {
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
  it('async handler is awaited before processed', async () => {
    let finished = false;
    const p = createProcessor(async () => {
      await tick();
      finished = true;
    });
    await p({ id: 'a' });
    expect(finished).toBe(true);
  });
  it('concurrent same-id: handler runs once, one processed, rest duplicate', async () => {
    const h = vi.fn(async () => {
      await tick();
    });
    const p = createProcessor(h);
    const r = await Promise.all([p({ id: 'a' }), p({ id: 'a' }), p({ id: 'a' })]);
    expect(h).toHaveBeenCalledTimes(1);
    expect(r.filter((x) => x === 'processed')).toHaveLength(1);
    expect(r.filter((x) => x === 'duplicate')).toHaveLength(2);
  });
  it('async handler failure rejects with the handler error', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });
  it('sync handler throw rejects with the handler error', async () => {
    const err = new Error('sync');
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
  it('concurrent callers of an always-failing event never get a success answer', async () => {
    const h = vi.fn(async () => {
      await tick();
      throw new Error('fail');
    });
    const p = createProcessor(h);
    const r = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    for (const x of r) expect(x.status).toBe('rejected');
  });
  it('concurrent caller is not told duplicate when first attempt fails', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      await tick();
      if (n++ === 0) throw new Error('first');
    });
    const p = createProcessor(h);
    const [a, b] = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(a.status).toBe('rejected');
    expect(b.status === 'fulfilled' ? b.value : 'rejected').not.toBe('duplicate');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });
  it('failure of one id does not affect others', async () => {
    const p = createProcessor((e) => {
      if (e.id === 'bad') throw new Error('bad');
    });
    await expect(p({ id: 'bad' })).rejects.toThrow('bad');
    expect(await p({ id: 'good' })).toBe('processed');
  });
  it('handler receives the event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const e = { id: 'a', payload: { x: 1 } };
    await p(e);
    expect(h).toHaveBeenCalledWith(e);
  });
  it('separate processors do not share state', async () => {
    const h = vi.fn();
    await createProcessor(h)({ id: 'a' });
    expect(await createProcessor(h)({ id: 'a' })).toBe('processed');
  });
});
