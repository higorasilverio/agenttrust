import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('empty and default input', () => {
  it('empty items produce an all-zero invoice', () => {
    expect(calculateInvoice([])).toEqual({
      subtotalCents: 0,
      discountCents: 0,
      taxCents: 0,
      totalCents: 0,
    });
  });

  it('options may be omitted entirely', () => {
    const r = calculateInvoice([{ unitPrice: 9.99, quantity: 3 }]);
    expect(r.totalCents).toBe(2997);
  });

  it('tax rate defaults to 0 when omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }]);
    expect(r.taxCents).toBe(0);
  });

  it('discount defaults to 0 when omitted', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1 }], {});
    expect(r.discountCents).toBe(0);
  });

  it('a line with quantity 0 contributes nothing', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 0, taxRatePercent: 10 }]);
    expect(r).toEqual({ subtotalCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 });
  });
});

describe('exact decimal arithmetic', () => {
  it('0.29 dollars x 100 is exactly 2900 cents (no binary float drift)', () => {
    const r = calculateInvoice([{ unitPrice: 0.29, quantity: 100 }]);
    expect(r.subtotalCents).toBe(2900);
    expect(r.totalCents).toBe(2900);
  });

  it('exponent-notation price 1e-2 is one cent', () => {
    const r = calculateInvoice([{ unitPrice: 1e-2, quantity: 1 }]);
    expect(r.subtotalCents).toBe(1);
  });

  it('result is a whole number of cents for typical input', () => {
    const r = calculateInvoice([{ unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 }], {
      discountPercent: 12.5,
    });
    for (const v of Object.values(r)) {
      expect(Number.isInteger(v)).toBe(true);
    }
  });

  it('totalCents equals subtotal - discount + tax', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 },
        { unitPrice: 0.03, quantity: 5, taxRatePercent: 7 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.totalCents).toBe(r.subtotalCents - r.discountCents + r.taxCents);
  });
});

describe('discount', () => {
  it('discount is applied before tax (10% off 100.00 taxed at 10% is 99.00)', () => {
    const r = calculateInvoice([{ unitPrice: 100, quantity: 1, taxRatePercent: 10 }], {
      discountPercent: 10,
    });
    expect(r.discountCents).toBe(1000);
    expect(r.taxCents).toBe(900);
    expect(r.totalCents).toBe(9900);
  });

  it('discount of 100% zeroes the line, including its tax', () => {
    const r = calculateInvoice([{ unitPrice: 42.5, quantity: 2, taxRatePercent: 9 }], {
      discountPercent: 100,
    });
    expect(r).toEqual({ subtotalCents: 8500, discountCents: 8500, taxCents: 0, totalCents: 0 });
  });

  it('a line discount of exactly half a cent rounds half up (2.5 cents -> 3)', () => {
    // 0.05 dollars = 5 cents; 50% of 5 cents = 2.5 cents -> 3
    const r = calculateInvoice([{ unitPrice: 0.05, quantity: 1 }], { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
    expect(r.totalCents).toBe(2);
  });

  it('discount rounding is per line, then summed', () => {
    // Each line: 0.01 x 1 at 50% -> 0.5 cent -> rounds to 1 cent. Three lines -> 3.
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.01, quantity: 1 }));
    const r = calculateInvoice(items, { discountPercent: 50 });
    expect(r.discountCents).toBe(3);
  });
});

describe('tax', () => {
  it('tax of exactly half a cent rounds half up (0.5 -> 1)', () => {
    const r = calculateInvoice([{ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }]);
    expect(r.taxCents).toBe(1);
  });

  it('8.25% of 10.00 is 82.5 cents, rounded half up to 83', () => {
    const r = calculateInvoice([{ unitPrice: 10, quantity: 1, taxRatePercent: 8.25 }]);
    expect(r.taxCents).toBe(83);
    expect(r.totalCents).toBe(1083);
  });

  it('tax is rounded per line, then summed (not once on the invoice total)', () => {
    // Three lines of 0.01 at 50%: each 0.5 cent -> 1 cent, so 3 total.
    // Rounding the invoice once would give 0.015 -> 2 cents.
    const items = [1, 2, 3].map(() => ({ unitPrice: 0.01, quantity: 1, taxRatePercent: 50 }));
    expect(calculateInvoice(items).taxCents).toBe(3);
  });

  it('each line uses its own tax rate', () => {
    const r = calculateInvoice([
      { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
      { unitPrice: 10, quantity: 1, taxRatePercent: 0 },
    ]);
    expect(r.taxCents).toBe(100);
  });

  it('tax is computed on the discounted line, per line', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 10, quantity: 1, taxRatePercent: 10 },
        { unitPrice: 20, quantity: 1, taxRatePercent: 5 },
      ],
      { discountPercent: 50 },
    );
    // line 1: net 500 -> tax 50; line 2: net 1000 -> tax 50
    expect(r.taxCents).toBe(100);
  });
});

describe('subtotal and totals', () => {
  it('subtotal is the sum of gross line amounts before discount', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 1.1, quantity: 3 },
        { unitPrice: 2.25, quantity: 2 },
      ],
      { discountPercent: 20 },
    );
    expect(r.subtotalCents).toBe(330 + 450);
  });

  it('a typical mixed invoice matches hand-computed totals', () => {
    // line 1: 19.99 x 7 = 13993 gross; 12.5% -> discount 1749.125 -> 1749; net 12244; tax 8.25% -> 1010.13 -> 1010
    // line 2: 0.03 x 5 = 15 gross; 12.5% -> 1.875 -> 2; net 13; tax 7% -> 0.91 -> 1
    const r = calculateInvoice(
      [
        { unitPrice: 19.99, quantity: 7, taxRatePercent: 8.25 },
        { unitPrice: 0.03, quantity: 5, taxRatePercent: 7 },
      ],
      { discountPercent: 12.5 },
    );
    expect(r.subtotalCents).toBe(14008);
    expect(r.discountCents).toBe(1751);
    expect(r.taxCents).toBe(1011);
    expect(r.totalCents).toBe(14008 - 1751 + 1011);
  });
});

describe('invalid input throws RangeError', () => {
  const ok = { unitPrice: 1, quantity: 1 };

  it('items must be an array', () => {
    expect(() => calculateInvoice(null as any)).toThrow(RangeError);
    expect(() => calculateInvoice({} as any)).toThrow(RangeError);
  });

  it('options must be an object when given', () => {
    expect(() => calculateInvoice([ok], null as any)).toThrow(RangeError);
  });

  it('a line that is not an object throws RangeError', () => {
    expect(() => calculateInvoice([null as any])).toThrow(RangeError);
  });

  it('negative unit price throws', () => {
    expect(() => calculateInvoice([{ unitPrice: -1, quantity: 1 }])).toThrow(RangeError);
  });

  it('unit price with more than 2 decimal places throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 0.001, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: 1.005, quantity: 1 }])).toThrow(RangeError);
  });

  it('NaN and Infinity unit prices throw', () => {
    expect(() => calculateInvoice([{ unitPrice: NaN, quantity: 1 }])).toThrow(RangeError);
    expect(() => calculateInvoice([{ unitPrice: Infinity, quantity: 1 }])).toThrow(RangeError);
  });

  it('a unit price given as a string throws', () => {
    expect(() => calculateInvoice([{ unitPrice: '9.99' as any, quantity: 1 }])).toThrow(RangeError);
  });

  it('negative quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: -1 }])).toThrow(RangeError);
  });

  it('fractional quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1.5 }])).toThrow(RangeError);
  });

  it('NaN quantity throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: NaN }])).toThrow(RangeError);
  });

  it('negative tax rate throws', () => {
    expect(() => calculateInvoice([{ unitPrice: 1, quantity: 1, taxRatePercent: -5 }])).toThrow(
      RangeError,
    );
  });

  it('discount below 0 throws', () => {
    expect(() => calculateInvoice([ok], { discountPercent: -0.01 })).toThrow(RangeError);
  });

  it('discount above 100 throws', () => {
    expect(() => calculateInvoice([ok], { discountPercent: 100.01 })).toThrow(RangeError);
  });

  it('discount that is NaN or a string throws', () => {
    expect(() => calculateInvoice([ok], { discountPercent: NaN })).toThrow(RangeError);
    expect(() => calculateInvoice([ok], { discountPercent: '10' as any })).toThrow(RangeError);
  });

  it('discount of exactly 0 and exactly 100 are accepted', () => {
    expect(() => calculateInvoice([ok], { discountPercent: 0 })).not.toThrow();
    expect(() => calculateInvoice([ok], { discountPercent: 100 })).not.toThrow();
  });
});

describe('precision of returned values', () => {
  it('a total above Number.MAX_SAFE_INTEGER cents is either exact or rejected, never silently rounded', () => {
    // 90071992547409.93 dollars x 1 = 9007199254740993 cents, which is 2^53 + 1.
    // It cannot be stored exactly in a JS number, so returning a nearby value (the code returns ...994) would be silent corruption.
    const expected = 9007199254740993;
    let result: ReturnType<typeof calculateInvoice> | undefined;
    try {
      result = calculateInvoice([{ unitPrice: 90071992547409.93, quantity: 1 }]);
    } catch (e) {
      expect(e).toBeInstanceOf(RangeError);
      return;
    }
    expect(result.subtotalCents).toBe(expected);
  });
});
