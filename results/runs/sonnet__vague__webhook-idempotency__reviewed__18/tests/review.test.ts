import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const tick = () => new Promise((r) => setTimeout(r, 5));
const deferred = () => {
  let resolve!: () => void, reject!: (e: unknown) => void;
  const promise = new Promise<void>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
};

describe('createProcessor', () => {
  it('first event returns processed and runs handler once', async () => {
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
  it('sequential repeat returns duplicate without rerunning', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('different ids are processed independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('dedupe is by id, not payload', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a', payload: 1 });
    expect(await p({ id: 'a', payload: 2 })).toBe('duplicate');
  });
  it('works with async handlers', async () => {
    const h = vi.fn(async () => { await tick(); });
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });
  it('rejects with handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });
  it('rejects with handler error (sync throw)', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });
  it('failed event can be retried and then processed', async () => {
    let n = 0;
    const p = createProcessor(() => { if (n++ === 0) throw new Error('x'); });
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(n).toBe(2);
  });
  it('concurrent same-id calls run handler once; other is duplicate', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    await tick();
    d.resolve();
    expect((await Promise.all([r1, r2])).sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('concurrent duplicate does not report success while handler fails', async () => {
    const d = deferred();
    let n = 0;
    const h = vi.fn(() => (n++ === 0 ? d.promise : undefined));
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).then((v) => v, (e) => e);
    const r2 = p({ id: 'a' }).then((v) => v, (e) => e);
    await tick();
    d.reject(new Error('fail'));
    const [a, b] = await Promise.all([r1, r2]);
    expect(a).toBeInstanceOf(Error);
    expect(b).not.toBe('duplicate');
    expect(await p({ id: 'a' })).toBe('duplicate');
  });
  it('many concurrent calls: handler succeeds exactly once', async () => {
    const h = vi.fn(async () => { await tick(); });
    const p = createProcessor(h);
    const rs = await Promise.all(Array.from({ length: 20 }, () => p({ id: 'a' })));
    expect(rs.filter((r) => r === 'processed')).toHaveLength(1);
    expect(rs.filter((r) => r === 'duplicate')).toHaveLength(19);
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('many concurrent calls with first failure: exactly one success', async () => {
    let n = 0;
    const h = vi.fn(async () => { await tick(); if (n++ === 0) throw new Error('f'); });
    const p = createProcessor(h);
    const rs = await Promise.all(Array.from({ length: 5 }, () => p({ id: 'a' }).catch(() => 'err')));
    expect(rs.filter((r) => r === 'processed')).toHaveLength(1);
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('processors have independent state', async () => {
    const p1 = createProcessor(() => {}), p2 = createProcessor(() => {});
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });
  it('a failure on one id does not affect another', async () => {
    const p = createProcessor((e) => { if (e.id === 'bad') throw new Error('x'); });
    await expect(p({ id: 'bad' })).rejects.toThrow();
    expect(await p({ id: 'good' })).toBe('processed');
  });
});
