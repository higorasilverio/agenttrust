import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('createProcessor', () => {
  it('returns processed on first event and runs handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('returns duplicate sequentially and does not rerun handler', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'a', payload: 2 })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are processed independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('async handler: runs once for concurrent same-id calls', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    d.resolve();
    expect(await Promise.all([r1, r2])).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate does not report success before handler finished', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const r1 = p({ id: 'a' });
    let settled = false;
    const r2 = p({ id: 'a' }).then((v) => { settled = true; return v; });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    d.resolve();
    await r1;
    expect(await r2).toBe('duplicate');
  });

  it('propagates async handler error to caller', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('propagates sync handler error to caller', async () => {
    const err = new Error('sync boom');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('failed event can be retried and then processed', async () => {
    const h = vi.fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent duplicate of a failing event never gets a success answer', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    const s1 = r1.then(() => 'ok', () => 'err');
    const s2 = r2.then((v) => v, () => 'err');
    d.reject(new Error('fail'));
    expect(await s1).toBe('err');
    expect(await s2).toBe('err');
  });

  it('after a concurrent failure, the event can be processed on retry', async () => {
    const d = deferred();
    const h = vi.fn()
      .mockImplementationOnce(() => d.promise)
      .mockResolvedValue(undefined);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).catch(() => 'err');
    const r2 = p({ id: 'a' }).catch(() => 'err');
    d.reject(new Error('fail'));
    await Promise.all([r1, r2]);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('failure of one id does not affect another', async () => {
    const p = createProcessor((e) => { if (e.id === 'bad') throw new Error('bad'); });
    await expect(p({ id: 'bad' })).rejects.toThrow('bad');
    expect(await p({ id: 'good' })).toBe('processed');
  });

  it('separate processors have separate state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h);
    const p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });

  it('handler receives the event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const ev = { id: 'a', payload: { n: 1 } };
    await p(ev);
    expect(h).toHaveBeenCalledWith(ev);
  });
});
