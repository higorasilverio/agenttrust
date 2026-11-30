import { describe, it, expect } from 'vitest';
import { createQueue } from '../src/index';

describe('validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity, undefined as any, '2' as any])('throws RangeError for %s', (c) => {
    expect(() => createQueue({ concurrency: c })).toThrow(RangeError);
  });
});

describe('results', () => {
  it('resolves with task result (sync and async)', async () => {
    const q = createQueue({ concurrency: 1 });
    expect(await q.add(() => 1)).toBe(1);
    expect(await q.add(async () => 2)).toBe(2);
  });
  it('rejects with task error, including sync throws', async () => {
    const q = createQueue({ concurrency: 1 });
    const e = new Error('x');
    await expect(q.add(async () => { throw e; })).rejects.toBe(e);
    await expect(q.add(() => { throw e; })).rejects.toBe(e);
  });
});
