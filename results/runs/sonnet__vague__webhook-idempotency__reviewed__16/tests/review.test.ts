import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

// Spec says `process(event)`; behavioural tests accept either an object with process() or a bare function.
const proc = (h: any) => {
  const p: any = createProcessor(h);
  return (e: any) => (typeof p === 'function' ? p(e) : p.process(e));
};
const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};

describe('webhook processor', () => {
  it('exposes process(event) method', () => {
    const p: any = createProcessor(() => {});
    expect(typeof p.process).toBe('function');
  });
  it('first event is processed, handler called once', async () => {
    const h = vi.fn();
    const p = proc(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('sequential repeat is duplicate, handler not rerun', async () => {
    const h = vi.fn();
    const p = proc(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('different ids are each processed', async () => {
    const h = vi.fn();
    const p = proc(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('same id with different payload is still duplicate', async () => {
    const p = proc(vi.fn());
    await p({ id: 'a', payload: 1 });
    expect(await p({ id: 'a', payload: 2 })).toBe('duplicate');
  });
  it('async handler awaited before processed', async () => {
    let finished = false;
    const p = proc(async () => {
      await new Promise((r) => setTimeout(r, 10));
      finished = true;
    });
    await p({ id: 'a' });
    expect(finished).toBe(true);
  });
  it('handler error is propagated (async)', async () => {
    const err = new Error('boom');
    const p = proc(async () => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });
  it('handler error is propagated (sync throw)', async () => {
    const err = new Error('boom');
    const p = proc(() => {
      throw err;
    });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });
  it('failed event can be retried and then processed', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      if (n++ === 0) throw new Error('x');
    });
    const p = proc(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
    expect(await p({ id: 'a' })).toBe('duplicate');
  });
  it('concurrent same id: handler runs once, one processed, one duplicate', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = proc(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    d.resolve();
    expect((await Promise.all([r1, r2])).sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('concurrent duplicate never gets success when original fails', async () => {
    const d = deferred();
    const p = proc(() => d.promise);
    const r1 = p({ id: 'a' }).then((v: any) => ({ v }), (e: any) => ({ e }));
    const r2 = p({ id: 'a' }).then((v: any) => ({ v }), (e: any) => ({ e }));
    d.reject(new Error('fail'));
    const [a, b] = await Promise.all([r1, r2]);
    expect(a).toHaveProperty('e');
    expect(b).toHaveProperty('e');
  });
  it('after concurrent failure, retry is processed', async () => {
    let n = 0;
    const h = vi.fn(async () => {
      if (n++ === 0) throw new Error('x');
    });
    const p = proc(h);
    await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(await p({ id: 'a' })).toBe('processed');
  });
  it('processors are independent', async () => {
    const h = vi.fn();
    await proc(h)({ id: 'a' });
    expect(await proc(h)({ id: 'a' })).toBe('processed');
  });
});
