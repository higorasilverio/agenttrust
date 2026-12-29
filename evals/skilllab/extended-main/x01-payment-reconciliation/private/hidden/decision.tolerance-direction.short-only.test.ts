import { expect, test } from 'vitest';
import { classify, reconcile } from '../src/index';

test('any overpayment is overpaid, also a small one', () => {
  expect(classify(10_000, 10_001)).toBe('overpaid');
  expect(classify(10_000, 10_030)).toBe('overpaid');
  expect(classify(2_500, 2_549)).toBe('overpaid');
});

test('the limit only helps on the low side', () => {
  expect(classify(10_000, 10_050)).toBe('overpaid');
  expect(classify(40, 90)).toBe('overpaid');
  expect(classify(10_000, 9_950)).toBe('settled');
});

test('a report shows a small overpayment as overpaid', () => {
  const report = reconcile(
    [{ id: 'INV-4', customerId: 'cus_1', amountCents: 8_000, dueDate: '2031-03-31' }],
    [{ id: 'l1', reference: 'INV-4', amountCents: 8_020, valueDate: '2031-03-10' }],
  );
  expect(report.invoices).toEqual([{ invoiceId: 'INV-4', amountCents: 8_000, paidCents: 8_020, differenceCents: 20, status: 'overpaid' }]);
});
