import { expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

test('acceptance: sums line items in cents', () => {
  const invoice = calculateInvoice([
    { unitPrice: 10, quantity: 2 },
    { unitPrice: 5.5, quantity: 1 },
  ]);

  expect(invoice).toEqual({ subtotalCents: 2550, discountCents: 0, taxCents: 0, totalCents: 2550 });
});

test('acceptance: adds tax', () => {
  const invoice = calculateInvoice([{ unitPrice: 20, quantity: 1, taxRatePercent: 10 }]);

  expect(invoice).toEqual({ subtotalCents: 2000, discountCents: 0, taxCents: 200, totalCents: 2200 });
});

test('acceptance: applies the discount before tax', () => {
  const invoice = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], { discountPercent: 10 });

  expect(invoice).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
});
