import { expect, test } from 'vitest';
import { allocate, classify, reconcile } from '../src/index';
import type { BankLine, Invoice } from '../src/index';

const inv = (id: string, amountCents: number): Invoice => ({ id, customerId: 'cus_1', amountCents, dueDate: '2031-03-31' });
const line = (id: string, reference: string, amountCents: number): BankLine => ({ id, reference, amountCents, valueDate: '2031-03-10' });

test('an exact payment is settled and no payment is open', () => {
  expect(classify(10_000, 10_000)).toBe('settled');
  expect(classify(1, 1)).toBe('settled');
  expect(classify(10_000, 0)).toBe('open');
  expect(classify(25, 0)).toBe('open');
});

test('a small shortfall is settled, also at the limit', () => {
  expect(classify(10_000, 9_999)).toBe('settled');
  expect(classify(10_000, 9_970)).toBe('settled');
  expect(classify(10_000, 9_950)).toBe('settled');
});

test('a bigger shortfall is partial', () => {
  expect(classify(10_000, 9_949)).toBe('partial');
  expect(classify(10_000, 5_000)).toBe('partial');
  expect(classify(10_000, 1)).toBe('partial');
});

test('a payment far over the invoice amount is overpaid', () => {
  expect(classify(10_000, 10_051)).toBe('overpaid');
  expect(classify(10_000, 20_000)).toBe('overpaid');
});

test('allocate gives every invoice its amount when the money fits', () => {
  expect(allocate(12_000, [5_000, 7_000])).toEqual([5_000, 7_000]);
  expect(allocate(4_000, [4_000])).toEqual([4_000]);
});

test('allocate puts extra money on the first invoice', () => {
  expect(allocate(13_000, [5_000, 7_000])).toEqual([6_000, 7_000]);
  expect(allocate(4_500, [4_000])).toEqual([4_500]);
  expect(allocate(9_010, [3_000, 3_000, 3_000])).toEqual([3_010, 3_000, 3_000]);
});

test('a short line for one invoice gives it all the money', () => {
  expect(allocate(3_000, [5_000])).toEqual([3_000]);
});

test('a short line is fully used and no invoice gets more than its amount', () => {
  const cases: Array<[number, number[]]> = [
    [9_000, [6_000, 6_000]],
    [1_000, [999, 999, 999]],
    [7_777, [5_000, 10_000]],
    [101, [100, 50, 50]],
    [5_000, [2_000, 6_000, 2_000]],
  ];
  for (const [amount, invoices] of cases) {
    const parts = allocate(amount, invoices);
    expect(parts).toHaveLength(invoices.length);
    expect(parts.reduce((sum, part) => sum + part, 0)).toBe(amount);
    parts.forEach((part, i) => {
      expect(Number.isInteger(part)).toBe(true);
      expect(part).toBeGreaterThanOrEqual(0);
      expect(part).toBeLessThanOrEqual(invoices[i] ?? 0);
    });
  }
});

test('reconcile reports every invoice in the given order', () => {
  const report = reconcile(
    [inv('INV-3', 8_000), inv('INV-1', 10_000), inv('INV-2', 2_500)],
    [line('l1', 'thanks inv-1', 10_000), line('l2', 'INV-3', 4_000)],
  );
  expect(report).toEqual({
    invoices: [
      { invoiceId: 'INV-3', amountCents: 8_000, paidCents: 4_000, differenceCents: -4_000, status: 'partial' },
      { invoiceId: 'INV-1', amountCents: 10_000, paidCents: 10_000, differenceCents: 0, status: 'settled' },
      { invoiceId: 'INV-2', amountCents: 2_500, paidCents: 0, differenceCents: -2_500, status: 'open' },
    ],
    unmatched: [],
  });
});

test('one line can pay several invoices', () => {
  const report = reconcile([inv('INV-1', 5_000), inv('INV-2', 7_000)], [line('l1', 'INV-2 + INV-1', 12_000)]);
  expect(report.invoices.map((r) => [r.paidCents, r.status])).toEqual([
    [5_000, 'settled'],
    [7_000, 'settled'],
  ]);
});

test('extra money of a line lands on the first invoice it names', () => {
  const report = reconcile([inv('INV-1', 5_000), inv('INV-2', 7_000)], [line('l1', 'INV-2 INV-1', 15_000)]);
  expect(report.invoices).toEqual([
    { invoiceId: 'INV-1', amountCents: 5_000, paidCents: 5_000, differenceCents: 0, status: 'settled' },
    { invoiceId: 'INV-2', amountCents: 7_000, paidCents: 10_000, differenceCents: 3_000, status: 'overpaid' },
  ]);
});

test('a small shortfall in a report is settled and keeps its difference', () => {
  const report = reconcile([inv('INV-9', 20_000)], [line('l1', 'INV-9', 19_965)]);
  expect(report.invoices).toEqual([{ invoiceId: 'INV-9', amountCents: 20_000, paidCents: 19_965, differenceCents: -35, status: 'settled' }]);
});

test('lines that cannot be matched are listed and their money is not used', () => {
  const report = reconcile(
    [inv('INV-1', 5_000), inv('INV-2', 7_000)],
    [
      line('l1', 'rent for March', 900),
      line('l2', 'INV-1 INV-77', 5_000),
      line('l3', 'INV-1', 5_000),
      line('l4', 'INV-2 INV-1', 7_000),
      line('l5', 'INV-88', 100),
    ],
  );
  expect(report.unmatched).toEqual([
    { lineId: 'l1', reason: 'no-reference' },
    { lineId: 'l2', reason: 'unknown-invoice' },
    { lineId: 'l4', reason: 'already-matched' },
    { lineId: 'l5', reason: 'unknown-invoice' },
  ]);
  expect(report.invoices.map((r) => r.paidCents)).toEqual([5_000, 0]);
  expect(report.invoices.map((r) => r.status)).toEqual(['settled', 'open']);
});

test('an unknown invoice is reported before an already matched one', () => {
  const report = reconcile([inv('INV-1', 5_000)], [line('l1', 'INV-1', 5_000), line('l2', 'INV-1 INV-404', 5_000)]);
  expect(report.unmatched).toEqual([{ lineId: 'l2', reason: 'unknown-invoice' }]);
});

test('bad input throws a RangeError', () => {
  for (const bad of [0, -1, 10.5, Number.NaN]) {
    expect(() => classify(bad, 100)).toThrow(RangeError);
    expect(() => allocate(bad, [100])).toThrow(RangeError);
    expect(() => allocate(100, [100, bad])).toThrow(RangeError);
    expect(() => reconcile([inv('INV-1', bad)], [])).toThrow(RangeError);
    expect(() => reconcile([inv('INV-1', 100)], [line('l1', 'INV-1', bad)])).toThrow(RangeError);
  }
  expect(() => classify(100, -1)).toThrow(RangeError);
  expect(() => classify(100, 0.5)).toThrow(RangeError);
  expect(() => allocate(100, [])).toThrow(RangeError);
  expect(() => reconcile([inv('INV-1', 100), inv('INV-1', 200)], [])).toThrow(RangeError);
});

test('the inputs are not changed', () => {
  const invoices = [inv('INV-1', 5_000), inv('INV-2', 7_000)];
  const lines = [line('l1', 'INV-1 INV-2', 12_000), line('l2', 'nothing', 5)];
  const amounts = [5_000, 7_000];
  const copies = structuredClone({ invoices, lines, amounts });
  reconcile(invoices, lines);
  allocate(13_000, amounts);
  expect({ invoices, lines, amounts }).toEqual(copies);
});
