import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
};

describe('createProcessor', () => {
  it('returns processed on first event and runs handler with the event', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    const ev = { id: 'a', payload: { x: 1 } };
    expect(await p(ev)).toBe('processed');
    expect(h).toHaveBeenCalledTimes(1);
    expect(h).toHaveBeenCalledWith(ev);
  });

  it('returns duplicate and does not rerun handler for a repeated id', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await p({ id: 'a' });
    expect(await p({ id: 'a' })).toBe('duplicate');
    expect(await p({ id: 'a', payload: 'different' })).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('treats different ids independently', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await p({ id: 'a' })).toBe('processed');
    expect(await p({ id: 'b' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('works with async handlers (awaits completion)', async () => {
    const d = deferred();
    const p = createProcessor(() => d.promise);
    let settled = false;
    const r = p({ id: 'a' }).then((v) => { settled = true; return v; });
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    d.resolve();
    expect(await r).toBe('processed');
  });

  it('propagates async handler error to the caller', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('propagates sync handler error to the caller', async () => {
    const err = new Error('sync boom');
    const p = createProcessor(() => { throw err; });
    await expect(p({ id: 'a' })).rejects.toBe(err);
  });

  it('allows retry after failure: handler runs again and returns processed', async () => {
    const h = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(undefined);
    const p = createProcessor(h);
    await expect(p({ id: 'a' })).rejects.toThrow('x');
    expect(await p({ id: 'a' })).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
    expect(await p({ id: 'a' })).toBe('duplicate');
  });

  it('concurrent same-id calls run the handler once', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' });
    const r2 = p({ id: 'a' });
    d.resolve();
    expect(await Promise.all([r1, r2])).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success while the first attempt is failing', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).then(() => 'ok', () => 'err');
    const r2 = p({ id: 'a' }).then((v) => v, () => 'err');
    d.reject(new Error('fail'));
    expect(await r1).toBe('err');
    expect(await r2).toBe('err');
  });

  it('after a failed concurrent attempt, a later retry is processed', async () => {
    const d = deferred();
    const h = vi.fn().mockImplementationOnce(() => d.promise).mockResolvedValue(undefined);
    const p = createProcessor(h);
    const r1 = p({ id: 'a' }).catch(() => 'err');
    const r2 = p({ id: 'a' }).catch(() => 'err');
    d.reject(new Error('fail'));
    await Promise.all([r1, r2]);
    expect(await p({ id: 'a' })).toBe('processed');
  });

  it('failure of one id does not affect another id', async () => {
    const h = vi.fn(async (e: { id: string }) => { if (e.id === 'bad') throw new Error('bad'); });
    const p = createProcessor(h);
    await expect(p({ id: 'bad' })).rejects.toThrow('bad');
    expect(await p({ id: 'good' })).toBe('processed');
  });

  it('many concurrent same-id calls run the handler exactly once', async () => {
    const h = vi.fn(async () => { await new Promise((r) => setTimeout(r, 5)); });
    const p = createProcessor(h);
    const res = await Promise.all(Array.from({ length: 20 }, () => p({ id: 'z' })));
    expect(res.filter((r) => r === 'processed')).toHaveLength(1);
    expect(res.filter((r) => r === 'duplicate')).toHaveLength(19);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('separate processors do not share state', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h);
    const p2 = createProcessor(h);
    await p1({ id: 'a' });
    expect(await p2({ id: 'a' })).toBe('processed');
  });
});
