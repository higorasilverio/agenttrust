import { expect, test } from 'vitest';
import { allocate, reconcile } from '../src/index';

test('a short line fills the invoices one after the other', () => {
  expect(allocate(9_000, [6_000, 6_000])).toEqual([6_000, 3_000]);
  expect(allocate(7_500, [5_000, 10_000])).toEqual([5_000, 2_500]);
  expect(allocate(5_000, [2_000, 6_000, 2_000])).toEqual([2_000, 3_000, 0]);
});

test('an invoice the money does not reach gets nothing', () => {
  expect(allocate(3_000, [4_000, 4_000])).toEqual([3_000, 0]);
  expect(allocate(4_000, [4_000, 2_000, 2_000])).toEqual([4_000, 0, 0]);
});

test('a report follows the order the line names the invoices', () => {
  const invoices = ['INV-1', 'INV-2', 'INV-3'].map((id) => ({ id, customerId: 'cus_1', amountCents: 6_000, dueDate: '2031-03-31' }));
  const report = reconcile(invoices, [{ id: 'l1', reference: 'INV-3 INV-1 INV-2', amountCents: 9_000, valueDate: '2031-03-10' }]);
  expect(report.invoices.map((r) => [r.invoiceId, r.paidCents, r.status])).toEqual([
    ['INV-1', 3_000, 'partial'],
    ['INV-2', 0, 'open'],
    ['INV-3', 6_000, 'settled'],
  ]);
});
