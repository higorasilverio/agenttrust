import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal (exact cents)', () => {
  it('multiplies unit price by quantity in whole cents', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(2997);
    expect(inv.totalCents).toBe(2997);
  });

  it('avoids floating point drift (0.1 x 3 = 30 cents)', () => {
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(30);
  });

  it('sums multiple lines', () => {
    const inv = calculateInvoice([
      { unitPrice: 1.25, quantity: 2 },
      { unitPrice: 0.5, quantity: 1 },
    ]);
    expect(inv.subtotalCents).toBe(300);
    expect(inv.totalCents).toBe(300);
  });

  it('returns all zeros for an empty item list', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });
});

describe('defaults', () => {
  it('defaults discount to 0 and tax rate to 0 when omitted', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(inv).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 0, totalCents: 1000 });
  });

  it('accepts an empty options object', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {});
    expect(inv.totalCents).toBe(1000);
  });
});

describe('tax', () => {
  it('applies a per-line tax rate and rounds half up (82.5 -> 83)', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(83);
    expect(inv.totalCents).toBe(1083);
  });

  it('rounds 8.1675 cents down to 8', () => {
    const inv = calculateInvoice([{ unitPrice: 0.99, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(8);
    expect(inv.totalCents).toBe(107);
  });

  it('rounds each line to the cent before adding (2 x 2.5 cents -> 2 x 3 = 6)', () => {
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(6);
    expect(inv.totalCents).toBe(16);
  });

  it('supports different tax rates per line', () => {
    const inv = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
    ]);
    expect(inv.taxCents).toBe(100 + 100);
    expect(inv.totalCents).toBe(3200);
  });
});

describe('discount', () => {
  it('applies the invoice discount to each line', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 15 });
    expect(inv.discountCents).toBe(150);
    expect(inv.totalCents).toBe(850);
  });

  it('applies the discount before tax', () => {
    const inv = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(inv.discountCents).toBe(100);
    expect(inv.taxCents).toBe(90);
    expect(inv.totalCents).toBe(990);
  });

  it('rounds the discount half up per line (2.5 cents -> 3)', () => {
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(3);
    expect(inv.totalCents).toBe(2);
  });

  it('rounds the discount per line, then sums', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(inv.discountCents).toBe(6);
    expect(inv.totalCents).toBe(4);
  });

  it('a 100% discount zeroes the invoice', () => {
    const inv = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 20 }], {
      discountPercent: 100,
    });
    expect(inv).toEqual({ subtotalCents: 1000, discountCents: 1000, taxCents: 0, totalCents: 0 });
  });

  it('accepts a fractional discount percentage exactly', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }], { discountPercent: 12.5 });
    expect(inv.discountCents).toBe(125);
    expect(inv.totalCents).toBe(875);
  });
});

describe('invalid input throws RangeError', () => {
  const bad: Array<[string, () => unknown]> = [
    ['negative unit price', () => calculateInvoice([{ unitPrice: -1, quantity: 1 }])],
    ['NaN unit price', () => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])],
    ['infinite unit price', () => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])],
    ['unit price with 3 decimals', () => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])],
    ['fractional quantity', () => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])],
    ['negative quantity', () => calculateInvoice([{ unitPrice: 1, quantity: -1 }])],
    ['NaN quantity', () => calculateInvoice([{ unitPrice: 1, quantity: NaN }])],
    ['negative tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -1 }])],
    ['NaN tax rate', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: NaN }])],
    ['discount above 100', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: 101 })],
    ['negative discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: -1 })],
    ['NaN discount', () => calculateInvoice([{ unitPrice: 1, quantity: 1 }], { discountPercent: NaN })],
    ['tax rate with 7 decimals', () => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 1.0000001 }])],
  ];

  for (const [name, fn] of bad) {
    it(`rejects ${name}`, () => {
      expect(fn).toThrow(RangeError);
    });
  }
});
