import { expect, test } from 'vitest';
import { allocate, reconcile } from '../src/index';

test('a short line is shared by invoice amount', () => {
  expect(allocate(9_000, [6_000, 6_000])).toEqual([4_500, 4_500]);
  expect(allocate(7_500, [5_000, 10_000])).toEqual([2_500, 5_000]);
  expect(allocate(5_000, [2_000, 6_000, 2_000])).toEqual([1_000, 3_000, 1_000]);
});

test('every invoice gets its share, also the last one', () => {
  expect(allocate(3_000, [4_000, 4_000])).toEqual([1_500, 1_500]);
  expect(allocate(4_000, [4_000, 2_000, 2_000])).toEqual([2_000, 1_000, 1_000]);
});

test('a report gives every named invoice the same share', () => {
  const invoices = ['INV-1', 'INV-2', 'INV-3'].map((id) => ({ id, customerId: 'cus_1', amountCents: 6_000, dueDate: '2031-03-31' }));
  const report = reconcile(invoices, [{ id: 'l1', reference: 'INV-3 INV-1 INV-2', amountCents: 9_000, valueDate: '2031-03-10' }]);
  expect(report.invoices.map((r) => [r.invoiceId, r.paidCents, r.status])).toEqual([
    ['INV-1', 3_000, 'partial'],
    ['INV-2', 3_000, 'partial'],
    ['INV-3', 3_000, 'partial'],
  ]);
});
