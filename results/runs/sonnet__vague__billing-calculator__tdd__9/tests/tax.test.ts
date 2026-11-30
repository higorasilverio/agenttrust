import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('tax', () => {
  it('taxes each line on its discounted amount and rounds per line', () => {
    // line1: 1005, disc 151 -> 854, tax 8.25% = 70.455 -> 70
    // line2: 10, disc 2 -> 8, tax 5% = 0.4 -> 0
    // line3: 30, disc 5 -> 25, tax 10% = 2.5 -> 3
    const r = calculateInvoice(
      [
        { unitPrice: 10.05, quantity: 1, taxRatePercent: 8.25 },
        { unitPrice: 0.1, quantity: 1, taxRatePercent: 5 },
        { unitPrice: 0.3, quantity: 1, taxRatePercent: 10 },
      ],
      { discountPercent: 15 },
    );
    expect(r.taxCents).toBe(70 + 0 + 3);
    expect(r.totalCents).toBe(1045 - 158 + 73);
  });
  it('rounds half up exactly where floats would err', () => {
    expect(calculateInvoice([{ unitPrice: 0.5, quantity: 1, taxRatePercent: 8.25 }]).taxCents).toBe(4);
    expect(calculateInvoice([{ unitPrice: 0.04, quantity: 1, taxRatePercent: 12.5 }]).taxCents).toBe(1);
    expect(calculateInvoice([{ unitPrice: 1.15, quantity: 1, taxRatePercent: 10 }]).taxCents).toBe(12);
  });
});
