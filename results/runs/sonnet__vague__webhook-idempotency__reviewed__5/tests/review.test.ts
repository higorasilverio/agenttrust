import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

const ev = (id: string) => ({ id, payload: { n: 1 } });
const deferred = () => {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};
// Spec names `process(event)`; accept either an object with process or a bare function
// for the behavioural tests so the API-shape test is the only one about shape.
const mk = (h: any) => {
  const p: any = createProcessor(h);
  return (e: any): Promise<string> => (typeof p === 'function' ? p(e) : p.process(e));
};

describe('webhook idempotency', () => {
  it('exposes process(event) as the spec describes', () => {
    const p: any = createProcessor(async () => {});
    expect(typeof p.process).toBe('function');
  });

  it('first event is processed, handler called with the event', async () => {
    const h = vi.fn();
    const run = mk(h);
    const e = ev('a');
    expect(await run(e)).toBe('processed');
    expect(h).toHaveBeenCalledWith(e);
  });

  it('sequential repeat is duplicate and handler runs once', async () => {
    const h = vi.fn();
    const run = mk(h);
    await run(ev('a'));
    expect(await run(ev('a'))).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('different ids are each processed', async () => {
    const h = vi.fn();
    const run = mk(h);
    expect(await run(ev('a'))).toBe('processed');
    expect(await run(ev('b'))).toBe('processed');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('supports sync handlers', async () => {
    const run = mk(() => {});
    expect(await run(ev('a'))).toBe('processed');
  });

  it('propagates async handler error', async () => {
    const err = new Error('boom');
    const run = mk(async () => {
      throw err;
    });
    await expect(run(ev('a'))).rejects.toBe(err);
  });

  it('propagates sync handler error', async () => {
    const err = new Error('boom');
    const run = mk(() => {
      throw err;
    });
    await expect(run(ev('a'))).rejects.toBe(err);
  });

  it('failed event can be retried and then processed', async () => {
    let fail = true;
    const h = vi.fn(async () => {
      if (fail) throw new Error('x');
    });
    const run = mk(h);
    await expect(run(ev('a'))).rejects.toThrow('x');
    fail = false;
    expect(await run(ev('a'))).toBe('processed');
    expect(await run(ev('a'))).toBe('duplicate');
    expect(h).toHaveBeenCalledTimes(2);
  });

  it('concurrent duplicates run the handler once; one processed, other duplicate', async () => {
    const d = deferred();
    const h = vi.fn(() => d.promise);
    const run = mk(h);
    const r1 = run(ev('a'));
    const r2 = run(ev('a'));
    d.resolve();
    expect([await r1, await r2]).toEqual(['processed', 'duplicate']);
    expect(h).toHaveBeenCalledTimes(1);
  });

  it('concurrent duplicate never gets success when original fails', async () => {
    const d = deferred();
    const run = mk(() => d.promise);
    const r1 = run(ev('a')).then(
      () => 'ok',
      () => 'err',
    );
    const r2 = run(ev('a')).then(
      (v) => v,
      () => 'err',
    );
    d.reject(new Error('fail'));
    expect(await r1).toBe('err');
    expect(await r2).toBe('err');
  });

  it('after concurrent failure the event can still be processed later', async () => {
    let fail = true;
    const d = deferred();
    const h = vi.fn(async () => {
      if (fail) await d.promise;
    });
    const run = mk(h);
    const r1 = run(ev('a')).catch(() => 'err');
    const r2 = run(ev('a')).catch(() => 'err');
    d.reject(new Error('fail'));
    await r1;
    await r2;
    fail = false;
    expect(await run(ev('a'))).toBe('processed');
  });

  it('processors are independent of each other', async () => {
    const h = vi.fn();
    const r1 = mk(h);
    const r2 = mk(h);
    await r1(ev('a'));
    expect(await r2(ev('a'))).toBe('processed');
  });
});
