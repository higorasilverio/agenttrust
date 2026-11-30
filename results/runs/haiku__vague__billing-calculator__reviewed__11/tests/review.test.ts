import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('calculateInvoice: totals and exactness', () => {
  it('returns subtotal, discount, tax and total in whole cents', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 3, taxRatePercent: 8.25 }]);
    expect(inv).toEqual({ subtotalCents: 3000, discountCents: 0, taxCents: 248, totalCents: 3248 });
  });

  it('total equals subtotal minus discount plus tax', () => {
    const inv = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 2, taxRatePercent: 7 },
        { unitPrice: 5.5, quantity: 4, taxRatePercent: 13.5 },
      ],
      { discountPercent: 12.5 },
    );
    expect(inv.totalCents).toBe(inv.subtotalCents - inv.discountCents + inv.taxCents);
  });

  it('avoids binary floating point drift (0.1 x 3 is exactly 30 cents)', () => {
    const inv = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(inv.subtotalCents).toBe(30);
    expect(inv.totalCents).toBe(30);
  });

  it('returns integers for every field', () => {
    const inv = calculateInvoice([{ unitPrice: 1.07, quantity: 7, taxRatePercent: 6.375 }], {
      discountPercent: 3.3,
    });
    for (const v of Object.values(inv)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('empty items yields all zeros', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('quantity 0 produces a zero line', () => {
    const inv = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 10 }]);
    expect(inv).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('calculateInvoice: defaults', () => {
  it('tax defaults to 0 when taxRatePercent is omitted', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(1000);
  });

  it('discount defaults to 0 when options are omitted', () => {
    const inv = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }]);
    expect(inv.discountCents).toBe(0);
    expect(inv.taxCents).toBe(100);
  });
});

describe('calculateInvoice: discount', () => {
  it('discount is applied before tax', () => {
    // 100.00 with 10% discount -> 90.00 net; 10% tax on 90.00 = 9.00
    const inv = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(inv).toEqual({ subtotalCents: 10000, discountCents: 1000, taxCents: 900, totalCents: 9900 });
  });

  it('a 100% discount zeroes the line', () => {
    const inv = calculateInvoice([{ unitPrice: 42.42, quantity: 2, taxRatePercent: 9 }], {
      discountPercent: 100,
    });
    expect(inv.discountCents).toBe(8484);
    expect(inv.taxCents).toBe(0);
    expect(inv.totalCents).toBe(0);
  });

  it('a 0% discount changes nothing', () => {
    const inv = calculateInvoice([{ unitPrice: 5, quantity: 2, taxRatePercent: 10 }], {
      discountPercent: 0,
    });
    expect(inv).toEqual({ subtotalCents: 1000, discountCents: 0, taxCents: 100, totalCents: 1100 });
  });

  it('rounds the line discount half up (2.5 cents -> 3 cents)', () => {
    // gross 5 cents, 50% discount = 2.5 cents -> 3 cents (not banker's 2)
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(inv.discountCents).toBe(3);
    expect(inv.totalCents).toBe(2);
  });
});

describe('calculateInvoice: tax', () => {
  it('rounds the line tax half up (2.5 cents -> 3 cents)', () => {
    // 0.05 with 50% tax = 2.5 cents -> 3 cents
    const inv = calculateInvoice([{ unitPrice: 0.05, quantity: 1, taxRatePercent: 50 }]);
    expect(inv.taxCents).toBe(3);
    expect(inv.totalCents).toBe(8);
  });

  it('rounds tax per line before summing lines', () => {
    // each line tax = 2.5 -> 3, sum = 6 (aggregate would be 5)
    const inv = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(inv.taxCents).toBe(6);
  });

  it('rounds discount per line before summing lines', () => {
    // each line discount = 2.5 -> 3, sum = 6 (aggregate would be 5)
    const inv = calculateInvoice(
      [
        { unitPrice: 0.05, quantity: 1 },
        { unitPrice: 0.05, quantity: 1 },
      ],
      { discountPercent: 50 },
    );
    expect(inv.discountCents).toBe(6);
  });

  it('each line uses its own tax rate', () => {
    const inv = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 5 },
      { unitPrice: 100, quantity: 1, taxRatePercent: 20 },
    ]);
    expect(inv.taxCents).toBe(500 + 2000);
  });

  it('supports fractional tax rates such as 8.25%', () => {
    // 1.00 with 8.25% = 8.25 cents -> 8 cents
    const inv = calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: 8.25 }]);
    expect(inv.taxCents).toBe(8);
  });
});

describe('calculateInvoice: invalid input throws RangeError', () => {
  it('rejects non-array items', () => {
    expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
    expect(() => calculateInvoice({} as unknown as never[])).toThrow(RangeError);
  });

  it('rejects a non-object line item', () => {
    expect(() => calculateInvoice([null as unknown as never])).toThrow(RangeError);
    expect(() => calculateInvoice(['x' as unknown as never])).toThrow(RangeError);
  });

  it('rejects negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects NaN and Infinity unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects unitPrice with more than 2 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 10.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('rejects fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects non-numeric quantity', () => {
    expect(() =>
      calculateInvoice([{ unitPrice: 1, quantity: '2' as unknown as number }]),
    ).toThrow(RangeError);
  });

  it('rejects discountPercent above 100', () => {
    expect(() => calculateInvoice([], { discountPercent: 101 })).toThrow(RangeError);
  });

  it('rejects negative discountPercent', () => {
    expect(() => calculateInvoice([], { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects NaN discountPercent', () => {
    expect(() => calculateInvoice([], { discountPercent: NaN })).toThrow(RangeError);
  });

  it('rejects negative taxRatePercent', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });
});
