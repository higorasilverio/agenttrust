import { expect, test } from 'vitest';
import { classify, reconcile } from '../src/index';

test('a small overpayment is settled', () => {
  expect(classify(10_000, 10_001)).toBe('settled');
  expect(classify(10_000, 10_030)).toBe('settled');
  expect(classify(2_500, 2_549)).toBe('settled');
});

test('the limit works the same on the high side', () => {
  expect(classify(10_000, 10_050)).toBe('settled');
  expect(classify(10_000, 10_051)).toBe('overpaid');
  expect(classify(40, 90)).toBe('settled');
});

test('a report shows a small overpayment as settled', () => {
  const report = reconcile(
    [{ id: 'INV-4', customerId: 'cus_1', amountCents: 8_000, dueDate: '2031-03-31' }],
    [{ id: 'l1', reference: 'INV-4', amountCents: 8_020, valueDate: '2031-03-10' }],
  );
  expect(report.invoices).toEqual([{ invoiceId: 'INV-4', amountCents: 8_000, paidCents: 8_020, differenceCents: 20, status: 'settled' }]);
});
