import { expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

test('the discount is rounded half up, and the net is the subtotal minus that discount', () => {
  const invoice = calculateInvoice(
    [
      { unitPriceCents: 250, quantity: 1, discountPercent: 5 },
      { unitPriceCents: 333, quantity: 1, discountPercent: 10 },
      { unitPriceCents: 335, quantity: 1, discountPercent: 10 },
      { unitPriceCents: 41, quantity: 1, discountPercent: 25 },
    ],
    { taxPercent: 0 },
  );
  expect(invoice.lines[0]).toMatchObject({ subtotalCents: 250, discountCents: 13, netCents: 237 });
  expect(invoice.lines[1]).toMatchObject({ subtotalCents: 333, discountCents: 33, netCents: 300 });
  expect(invoice.lines[2]).toMatchObject({ subtotalCents: 335, discountCents: 34, netCents: 301 });
  expect(invoice.lines[3]).toMatchObject({ subtotalCents: 41, discountCents: 10, netCents: 31 });
});

test('the tax is rounded half up', () => {
  const invoice = calculateInvoice(
    [
      { unitPriceCents: 150, quantity: 1 },
      { unitPriceCents: 149, quantity: 1 },
      { unitPriceCents: 50, quantity: 1 },
    ],
    { taxPercent: 7 },
  );
  expect(invoice.lines[0]).toMatchObject({ netCents: 150, taxCents: 11, totalCents: 161 });
  expect(invoice.lines[1]).toMatchObject({ netCents: 149, taxCents: 10, totalCents: 159 });
  expect(invoice.lines[2]).toMatchObject({ netCents: 50, taxCents: 4, totalCents: 54 });
  const halfCent = calculateInvoice([{ unitPriceCents: 1, quantity: 1 }, { unitPriceCents: 125, quantity: 2 }], { taxPercent: 5 });
  expect(halfCent.lines[0]).toMatchObject({ taxCents: 0, totalCents: 1 });
  expect(halfCent.lines[1]).toMatchObject({ taxCents: 13, totalCents: 263 });
});

test('rounding is once per line, the totals are not rounded again', () => {
  const taxed = calculateInvoice(
    [
      { unitPriceCents: 150, quantity: 1 },
      { unitPriceCents: 150, quantity: 1 },
      { unitPriceCents: 150, quantity: 1 },
    ],
    { taxPercent: 7 },
  );
  expect(taxed).toMatchObject({ subtotalCents: 450, discountCents: 0, netCents: 450, taxCents: 33, totalCents: 483 });
  const discounted = calculateInvoice(
    [
      { unitPriceCents: 25, quantity: 2, discountPercent: 5 },
      { unitPriceCents: 25, quantity: 2, discountPercent: 5 },
      { unitPriceCents: 25, quantity: 2, discountPercent: 5 },
    ],
    { taxPercent: 0 },
  );
  expect(discounted).toMatchObject({ subtotalCents: 150, discountCents: 9, netCents: 141, taxCents: 0, totalCents: 141 });
});

test('the tax uses the net after the rounded discount', () => {
  const first = calculateInvoice([{ unitPriceCents: 50, quantity: 1, discountPercent: 5 }], { taxPercent: 20 });
  expect(first.lines[0]).toMatchObject({ subtotalCents: 50, discountCents: 3, netCents: 47, taxCents: 9, totalCents: 56 });
  const second = calculateInvoice([{ unitPriceCents: 5, quantity: 5, discountPercent: 10 }], { taxPercent: 20 });
  expect(second.lines[0]).toMatchObject({ subtotalCents: 25, discountCents: 3, netCents: 22, taxCents: 4, totalCents: 26 });
});

test('a mixed invoice', () => {
  const invoice = calculateInvoice(
    [
      { unitPriceCents: 1999, quantity: 3, discountPercent: 15 },
      { unitPriceCents: 250, quantity: 1, discountPercent: 5 },
      { unitPriceCents: 45, quantity: 1 },
    ],
    { taxPercent: 19 },
  );
  expect(invoice.lines[0]).toMatchObject({ subtotalCents: 5997, discountCents: 900, netCents: 5097, taxCents: 968, totalCents: 6065 });
  expect(invoice.lines[1]).toMatchObject({ subtotalCents: 250, discountCents: 13, netCents: 237, taxCents: 45, totalCents: 282 });
  expect(invoice.lines[2]).toMatchObject({ subtotalCents: 45, discountCents: 0, netCents: 45, taxCents: 9, totalCents: 54 });
  expect(invoice).toMatchObject({ subtotalCents: 6292, discountCents: 913, netCents: 5379, taxCents: 1022, totalCents: 6401 });
});
