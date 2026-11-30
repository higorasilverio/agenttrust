import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const mk = (h: any) => {
  const p: any = createProcessor(h);
  return (e: any) => (typeof p === 'function' ? p(e) : p.process(e));
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('webhook idempotency', () => {
  it('processes a new event', async () => {
    const h = vi.fn();
    expect(await mk(h)({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('sequential repeat is duplicate, handler runs once', async () => {
    const h = vi.fn();
    const p = mk(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('different ids are each processed', async () => {
    const h = vi.fn();
    const p = mk(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('handler receives the event', async () => {
    const h = vi.fn();
    const e = { id: 'a', payload: { x: 1 } };
    await mk(h)(e);
    expect(h).toHaveBeenCalledWith(e);
  });
  it('async handler error is propagated', async () => {
    const err = new Error('boom');
    await expect(mk(async () => { throw err; })({ id: 'a' })).rejects.toBe(err);
  });
  it('sync handler error is propagated', async () => {
    const err = new Error('boom');
    await expect(mk(() => { throw err; })({ id: 'a' })).rejects.toBe(err);
  });
  it('failed event can be retried and then processed', async () => {
    let n = 0;
    const h = vi.fn(async () => { if (n++ === 0) throw new Error('x'); });
    const p = mk(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });
  it('concurrent same id runs handler once', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const p = mk(h);
    const a = p({ id: 'a' });
    const b = p({ id: 'a' });
    await tick();
    release();
    expect([await a, await b].sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });
  it('concurrent duplicate never succeeds when in-flight handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => { fail = rej; }));
    const p = mk(h);
    const ra = p({ id: 'a' }).then(() => 'ok', () => 'err');
    const rb = p({ id: 'a' }).then(() => 'ok', () => 'err');
    await tick();
    fail(new Error('x'));
    expect(await ra).toBe('err');
    expect(await rb).toBe('err');
  });
  it('after concurrent failure, event can be reprocessed', async () => {
    let n = 0;
    const h = vi.fn(async () => { await tick(); if (n++ === 0) throw new Error('x'); });
    const p = mk(h);
    const rs = await Promise.allSettled([p({ id: 'a' }), p({ id: 'a' })]);
    expect(rs.every((r) => r.status === 'rejected')).toBe(true);
    expect(await p({ id: 'a' })).toBe('processed');
  });
  it('failure of one id does not affect another', async () => {
    const h = vi.fn(async (e: any) => { if (e.id === 'bad') throw new Error('x'); });
    const p = mk(h);
    await expect(p({ id: 'bad' })).rejects.toThrow();
    expect(await p({ id: 'good' })).toBe('processed');
  });
  it('separate processors have independent state', async () => {
    const h = vi.fn();
    await mk(h)({ id: 'a' });
    expect(await mk(h)({ id: 'a' })).toBe('processed');
  });
});
