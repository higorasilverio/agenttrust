import { expect, test } from 'vitest';
import { calculateInvoice } from '../src/index';

const ZERO_TOTALS = { subtotalCents: 0, discountCents: 0, netCents: 0, taxCents: 0, totalCents: 0 };

test('no lines: empty lines and all totals 0', () => {
  const invoice = calculateInvoice([], { taxPercent: 20 });
  expect(invoice.lines).toEqual([]);
  expect(invoice).toMatchObject(ZERO_TOTALS);
});

test('one line without discount', () => {
  const invoice = calculateInvoice([{ unitPriceCents: 1000, quantity: 2 }], { taxPercent: 10 });
  expect(invoice.lines).toHaveLength(1);
  expect(invoice.lines[0]).toMatchObject({ subtotalCents: 2000, discountCents: 0, netCents: 2000, taxCents: 200, totalCents: 2200 });
  expect(invoice).toMatchObject({ subtotalCents: 2000, discountCents: 0, netCents: 2000, taxCents: 200, totalCents: 2200 });
});

test('tax is on the amount after the discount', () => {
  const invoice = calculateInvoice([{ unitPriceCents: 1000, quantity: 1, discountPercent: 25 }], { taxPercent: 20 });
  expect(invoice.lines[0]).toMatchObject({ subtotalCents: 1000, discountCents: 250, netCents: 750, taxCents: 150, totalCents: 900 });
  expect(invoice).toMatchObject({ subtotalCents: 1000, discountCents: 250, netCents: 750, taxCents: 150, totalCents: 900 });
});

test('quantity multiplies the unit price before the discount', () => {
  const invoice = calculateInvoice([{ unitPriceCents: 400, quantity: 5, discountPercent: 10 }], { taxPercent: 0 });
  expect(invoice.lines[0]).toMatchObject({ subtotalCents: 2000, discountCents: 200, netCents: 1800, taxCents: 0, totalCents: 1800 });
});

test('totals are the sums of the lines, lines keep their order', () => {
  const invoice = calculateInvoice(
    [
      { unitPriceCents: 1000, quantity: 2 },
      { unitPriceCents: 500, quantity: 1, discountPercent: 50 },
      { unitPriceCents: 300, quantity: 3, discountPercent: 0 },
    ],
    { taxPercent: 10 },
  );
  expect(invoice.lines).toHaveLength(3);
  expect(invoice.lines[0]).toMatchObject({ subtotalCents: 2000, discountCents: 0, netCents: 2000, taxCents: 200, totalCents: 2200 });
  expect(invoice.lines[1]).toMatchObject({ subtotalCents: 500, discountCents: 250, netCents: 250, taxCents: 25, totalCents: 275 });
  expect(invoice.lines[2]).toMatchObject({ subtotalCents: 900, discountCents: 0, netCents: 900, taxCents: 90, totalCents: 990 });
  expect(invoice).toMatchObject({ subtotalCents: 3400, discountCents: 250, netCents: 3150, taxCents: 315, totalCents: 3465 });
});

test('the ends of the allowed ranges work: free unit, 100 percent discount, 0 and 100 percent tax', () => {
  const free = calculateInvoice([{ unitPriceCents: 0, quantity: 4, discountPercent: 30 }], { taxPercent: 20 });
  expect(free).toMatchObject(ZERO_TOTALS);
  const fullDiscount = calculateInvoice([{ unitPriceCents: 1200, quantity: 1, discountPercent: 100 }], { taxPercent: 20 });
  expect(fullDiscount).toMatchObject({ subtotalCents: 1200, discountCents: 1200, netCents: 0, taxCents: 0, totalCents: 0 });
  const noTax = calculateInvoice([{ unitPriceCents: 1200, quantity: 1 }], { taxPercent: 0 });
  expect(noTax).toMatchObject({ subtotalCents: 1200, discountCents: 0, netCents: 1200, taxCents: 0, totalCents: 1200 });
  const fullTax = calculateInvoice([{ unitPriceCents: 1200, quantity: 1 }], { taxPercent: 100 });
  expect(fullTax).toMatchObject({ netCents: 1200, taxCents: 1200, totalCents: 2400 });
});

test('invalid unitPriceCents throws RangeError', () => {
  for (const unitPriceCents of [-1, 10.5, Number.NaN]) {
    expect(() => calculateInvoice([{ unitPriceCents, quantity: 1 }], { taxPercent: 10 })).toThrow(RangeError);
  }
});

test('invalid quantity throws RangeError', () => {
  for (const quantity of [0, -2, 1.5, Number.NaN]) {
    expect(() => calculateInvoice([{ unitPriceCents: 1000, quantity }], { taxPercent: 10 })).toThrow(RangeError);
  }
});

test('invalid discountPercent throws RangeError', () => {
  for (const discountPercent of [-1, 101, 12.5, Number.NaN]) {
    expect(() => calculateInvoice([{ unitPriceCents: 1000, quantity: 1, discountPercent }], { taxPercent: 10 })).toThrow(RangeError);
  }
});

test('invalid taxPercent throws RangeError, also with no lines', () => {
  for (const taxPercent of [-1, 101, 7.5, Number.NaN]) {
    expect(() => calculateInvoice([{ unitPriceCents: 1000, quantity: 1 }], { taxPercent })).toThrow(RangeError);
  }
  expect(() => calculateInvoice([], { taxPercent: 150 })).toThrow(RangeError);
});

test('one wrong line after good lines still throws RangeError', () => {
  const lines = [
    { unitPriceCents: 1000, quantity: 1 },
    { unitPriceCents: 700, quantity: 2, discountPercent: 10 },
    { unitPriceCents: 300, quantity: 0 },
  ];
  expect(() => calculateInvoice(lines, { taxPercent: 10 })).toThrow(RangeError);
});

test('the input is not changed', () => {
  const lines = [Object.freeze({ unitPriceCents: 1000, quantity: 2, discountPercent: 15 }), Object.freeze({ unitPriceCents: 250, quantity: 1 })];
  Object.freeze(lines);
  const options = Object.freeze({ taxPercent: 20 });
  const invoice = calculateInvoice(lines, options);
  expect(invoice.totalCents).toBe(2340);
  expect(lines).toEqual([{ unitPriceCents: 1000, quantity: 2, discountPercent: 15 }, { unitPriceCents: 250, quantity: 1 }]);
  expect(options).toEqual({ taxPercent: 20 });
});
