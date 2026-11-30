import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

// Requirements derived from SPEC.md (one assertion focus per test):
// R1  calculateInvoice(items, options) is exported from src/index.ts
// R2  result is exact, in whole cents (integers)
// R3  discount is applied to each line before tax
// R4  each line has its own tax rate; default 0
// R5  each line rounds half up to the cent, then lines are summed
// R6  invalid input throws RangeError
// R7  unitPrice has at most 2 decimals; negative prices invalid
// R8  quantity is a non-negative integer
// R9  discountPercent in [0, 100], default 0
// R10 taxRatePercent in [0, 100]
// R11 items must be an array; empty invoice is all zeros

describe('R1 API', () => {
  it('exports calculateInvoice as a function', () => {
    expect(typeof calculateInvoice).toBe('function');
  });

  it('works when options argument is omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.totalCents).toBe(1000);
  });
});

describe('R2 exact whole cents', () => {
  it('sums 0.10 x 3 exactly as 30 cents (no float drift)', () => {
    const r = calculateInvoice([{ unitPrice: 0.1, quantity: 3 }]);
    expect(r.subtotalCents).toBe(30);
    expect(r.totalCents).toBe(30);
  });

  it('returns integer values for every field', () => {
    const r = calculateInvoice(
      [{ unitPrice: 19.99, quantity: 3, taxRatePercent: 8.25 }],
      { discountPercent: 12.5 },
    );
    for (const v of [r.subtotalCents, r.discountCents, r.taxCents, r.totalCents]) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('handles large but safe quantities exactly', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 1000000 }]);
    expect(r.subtotalCents).toBe(1999000000);
  });
});

describe('R3 discount applied before tax', () => {
  it('taxes the discounted amount, not the list price', () => {
    // 10.00, 10% off -> net 9.00; 10% tax on 9.00 -> 0.90; total 9.90
    const r = calculateInvoice(
      [{ unitPrice: 10, quantity: 1, taxRatePercent: 10 }],
      { discountPercent: 10 },
    );
    expect(r.discountCents).toBe(100);
    expect(r.taxCents).toBe(90);
    expect(r.totalCents).toBe(990);
  });

  it('computes 99.99 with 15% off and 8.25% tax', () => {
    // subtotal 9999; discount 1499.85 -> 1500; net 8499; tax 701.1675 -> 701; total 9200
    const r = calculateInvoice(
      [{ unitPrice: 99.99, quantity: 1, taxRatePercent: 8.25 }],
      { discountPercent: 15 },
    );
    expect(r.subtotalCents).toBe(9999);
    expect(r.discountCents).toBe(1500);
    expect(r.taxCents).toBe(701);
    expect(r.totalCents).toBe(9200);
  });
});

describe('R4 per-line tax rate', () => {
  it('uses each line own tax rate', () => {
    // line A: 100.00 @ 10% = 10.00; line B: 50.00 @ 0% = 0
    const r = calculateInvoice([
      { unitPrice: 100, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 50, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(1000);
    expect(r.totalCents).toBe(16000);
  });

  it('defaults tax rate to 0 when omitted', () => {
    const r = calculateInvoice([{ unitPrice: 25, quantity: 2 }]);
    expect(r.taxCents).toBe(0);
    expect(r.totalCents).toBe(5000);
  });
});

describe('R5 per-line half-up rounding then sum', () => {
  it('rounds tax half up on each line before summing', () => {
    // each line: 0.05 @ 50% -> tax 0.025 -> rounds to 0.03 per line; sum 0.06
    // (a single total-level rounding would give 0.05)
    const r = calculateInvoice([
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
      { unitPrice: 0.05, quantity: 1, taxRatePercent: 50 },
    ]);
    expect(r.taxCents).toBe(6);
    expect(r.totalCents).toBe(10 + 6);
  });

  it('rounds half up on discount: 0.05 at 50% off -> discount 3 cents', () => {
    // 5 cents * 50% = 2.5 cents -> half up = 3
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('rounds half up on tax: 0.01 at 50% -> 0.5 cent -> 1 cent', () => {
    const r = calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(1);
  });

  it('total equals subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 3.33, quantity: 3, taxRatePercent: 7.5 },
        { unitPrice: 0.99, quantity: 7, taxRatePercent: 8.25 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('R6/R7 unitPrice validation', () => {
  it('rejects a price with 3 decimal places', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.001, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects 1.005 (more than 2 decimals, not representable)', () => {
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a negative unitPrice', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects NaN and Infinity', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('rejects a string price', () => {
    expect(() => calculateInvoice([{ unitPrice: '10' as unknown as number, quantity: 1 }])).toThrow(RangeError);
  });

  it('accepts a zero price', () => {
    const r = calculateInvoice([{ unitPrice: 0, quantity: 5, taxRatePercent: 10 }]);
    expect(r.totalCents).toBe(0);
  });
});

describe('R8 quantity validation', () => {
  it('rejects negative quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('rejects fractional quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('rejects NaN quantity', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('accepts quantity 0 as zero-line invoice', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 0, taxRatePercent: 8 }]);
    expect(r).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('R9 discountPercent validation and bounds', () => {
  const item = [{ unitPrice: 10, quantity: 1 }];

  it('accepts 0 and 100 as boundaries', () => {
    expect(calculateInvoice(item, { discountPercent: 0 }).totalCents).toBe(1000);
    expect(calculateInvoice(item, { discountPercent: 100 }).totalCents).toBe(0);
  });

  it('rejects discount above 100', () => {
    expect(() => calculateInvoice(item, { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('rejects negative discount', () => {
    expect(() => calculateInvoice(item, { discountPercent: -1 })).toThrow(RangeError);
  });

  it('rejects discount with more than 2 decimals', () => {
    expect(() => calculateInvoice(item, { discountPercent: 10.123 })).toThrow(RangeError);
  });

  it('rejects non-numeric discount', () => {
    expect(() => calculateInvoice(item, { discountPercent: '10' as unknown as number })).toThrow(RangeError);
  });

  it('rejects NaN discount', () => {
    expect(() => calculateInvoice(item, { discountPercent: NaN })).toThrow(RangeError);
  });
});

describe('R10 taxRatePercent validation and bounds', () => {
  it('accepts 100 as boundary', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 100 }]);
    expect(r.taxCents).toBe(1000);
  });

  it('rejects tax above 100', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 100.01 }])).toThrow(RangeError);
  });

  it('rejects negative tax rate', () => {
    expect(() => calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: -5 }])).toThrow(RangeError);
  });
});

describe('R11 items shape', () => {
  it('empty items gives all-zero invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('rejects non-array items', () => {
    expect(() => calculateInvoice(null as unknown as never[])).toThrow(RangeError);
    expect(() => calculateInvoice({} as unknown as never[])).toThrow(RangeError);
  });

  it('rejects a null line item', () => {
    expect(() => calculateInvoice([null as unknown as { unitPrice: number; quantity: number }])).toThrow(RangeError);
  });
});
