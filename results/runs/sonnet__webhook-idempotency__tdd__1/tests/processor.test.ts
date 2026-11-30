import { describe, it, expect, vi } from 'vitest';
import { createProcessor } from '../src/index';

describe('rule 2: duplicates', () => {
  it('does not rerun handler after success', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const process = createProcessor(handler);
    await process({ id: 'a' });
    await expect(process({ id: 'a' })).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

function deferred() {
  let resolve!: () => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<void>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('rule 3: concurrent calls', () => {
  it('waits for in-flight attempt and resolves duplicate on success', async () => {
    const d = deferred();
    const handler = vi.fn().mockReturnValue(d.promise);
    const process = createProcessor(handler);
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    d.resolve();
    await expect(first).resolves.toBe('processed');
    await expect(second).resolves.toBe('duplicate');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('rejects waiters with the same error on failure', async () => {
    const d = deferred();
    const handler = vi.fn().mockReturnValue(d.promise);
    const process = createProcessor(handler);
    const err = new Error('boom');
    const first = process({ id: 'a' });
    const second = process({ id: 'a' });
    d.reject(err);
    await expect(first).rejects.toBe(err);
    await expect(second).rejects.toBe(err);
    expect(handler).toHaveBeenCalledTimes(1);
  });
});

describe('rules 4 and 5: failures', () => {
  it('rejects with handler error and retries later', async () => {
    const err = new Error('boom');
    const handler = vi.fn().mockRejectedValueOnce(err).mockResolvedValue(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a' })).rejects.toBe(err);
    await expect(process({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });

  it('treats synchronous throw as failure without throwing synchronously', async () => {
    const err = new Error('sync');
    const handler = vi.fn().mockImplementationOnce(() => {
      throw err;
    });
    const process = createProcessor(handler);
    let p: Promise<unknown> | undefined;
    expect(() => {
      p = process({ id: 'a' });
    }).not.toThrow();
    await expect(p).rejects.toBe(err);
    await expect(process({ id: 'a' })).resolves.toBe('processed');
  });

  it('supports sync handlers returning void', async () => {
    const process = createProcessor(() => {});
    await expect(process({ id: 'a' })).resolves.toBe('processed');
  });
});

describe('rule 6: independence', () => {
  it('slow event does not block another', async () => {
    const d = deferred();
    const handler = vi.fn((e: { id: string }) => (e.id === 'slow' ? d.promise : undefined));
    const process = createProcessor(handler);
    const slow = process({ id: 'slow' });
    await expect(process({ id: 'fast' })).resolves.toBe('processed');
    d.resolve();
    await expect(slow).resolves.toBe('processed');
  });
});

describe('rule 7: separate state', () => {
  it('processors do not share state', async () => {
    const handler = vi.fn();
    const p1 = createProcessor(handler);
    const p2 = createProcessor(handler);
    await p1({ id: 'a' });
    await expect(p2({ id: 'a' })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledTimes(2);
  });
});

describe('rule 1: first event', () => {
  it('runs handler and resolves processed', async () => {
    const handler = vi.fn().mockResolvedValue(undefined);
    const process = createProcessor(handler);
    await expect(process({ id: 'a', payload: 1 })).resolves.toBe('processed');
    expect(handler).toHaveBeenCalledWith({ id: 'a', payload: 1 });
  });
});
