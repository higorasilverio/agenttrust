import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const ev = (id: string) => ({ id, payload: { n: 1 } });
const run = (p: any, e: any) => (typeof p === 'function' ? p(e) : p.process(e));

describe('webhook idempotency', () => {
  it('exposes process(event) as the spec names it', () => {
    const p: any = createProcessor(async () => {});
    expect(typeof p.process).toBe('function');
  });

  it('processes a new event and calls handler with it', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await run(p, ev('a'))).toBe('processed');
    expect(h).toHaveBeenCalledWith(ev('a'));
  });

  it('returns duplicate for a repeated id and runs handler once', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    await run(p, ev('a'));
    expect(await run(p, ev('a'))).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are each processed', async () => {
    const h = vi.fn();
    const p = createProcessor(h);
    expect(await run(p, ev('a'))).toBe('processed');
    expect(await run(p, ev('b'))).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('propagates the handler error (async)', async () => {
    const err = new Error('boom');
    const p = createProcessor(async () => { throw err; });
    await expect(run(p, ev('a'))).rejects.toBe(err);
  });

  it('propagates the handler error (sync throw)', async () => {
    const err = new Error('boom');
    const p = createProcessor(() => { throw err; });
    await expect(run(p, ev('a'))).rejects.toBe(err);
  });

  it('failed event can be retried and then processed', async () => {
    let fail = true;
    const h = vi.fn(async () => { if (fail) throw new Error('x'); });
    const p = createProcessor(h);
    await expect(run(p, ev('a'))).rejects.toThrow('x');
    fail = false;
    expect(await run(p, ev('a'))).toBe('processed');
    expect(await run(p, ev('a'))).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent duplicates run the handler once', async () => {
    let release!: () => void;
    const h = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const p = createProcessor(h);
    const a = run(p, ev('a'));
    const b = run(p, ev('a'));
    release();
    const res = await Promise.all([a, b]);
    expect(res.sort()).toEqual(['duplicate', 'processed']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success if in-flight handler fails', async () => {
    let fail!: (e: Error) => void;
    const h = vi.fn(() => new Promise<void>((_, rej) => { fail = rej; }));
    const p = createProcessor(h);
    const a = run(p, ev('a')).then(() => 'ok', (e: Error) => e.message);
    const b = run(p, ev('a')).then(() => 'ok', (e: Error) => e.message);
    fail(new Error('nope'));
    expect(await Promise.all([a, b])).toEqual(['nope', 'nope']);
  });

  it('after a concurrent failure, a later retry runs the handler again', async () => {
    let calls = 0;
    const p = createProcessor(async () => { if (calls++ === 0) throw new Error('x'); });
    const a = run(p, ev('a')).catch(() => 'err');
    const b = run(p, ev('a')).catch(() => 'err');
    await Promise.all([a, b]);
    expect(await run(p, ev('a'))).toBe('processed');
  });

  it('processors are independent of each other', async () => {
    const h = vi.fn();
    const p1 = createProcessor(h), p2 = createProcessor(h);
    await run(p1, ev('a'));
    expect(await run(p2, ev('a'))).toBe('processed');
  });
});
