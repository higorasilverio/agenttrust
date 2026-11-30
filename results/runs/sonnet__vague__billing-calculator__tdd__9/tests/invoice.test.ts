import { describe, it, expect } from 'vitest';
import { calculateInvoice } from '../src/index';

describe('subtotal', () => {
  it('sums unitPrice*quantity in cents', () => {
    const r = calculateInvoice([
      { unitPrice: 19.99, quantity: 3 },
      { unitPrice: 0.1, quantity: 1 },
    ]);
    expect(r).toEqual({ subtotalCents: 6007, discountCents: 0, taxCents: 0, totalCents: 6007 });
  });
  it('empty list gives zeros', () => {
    expect(calculateInvoice([]).totalCents).toBe(0);
  });
});

describe('discount', () => {
  it('applies discount per line, rounding half up each line', () => {
    const r = calculateInvoice(
      [
        { unitPrice: 10.05, quantity: 1 },
        { unitPrice: 0.1, quantity: 1 },
        { unitPrice: 0.3, quantity: 1 },
      ],
      { discountPercent: 15 },
    );
    expect(r.subtotalCents).toBe(1045);
    expect(r.discountCents).toBe(151 + 2 + 5);
    expect(r.totalCents).toBe(1045 - 158);
  });
  it('100 percent discount zeroes the invoice', () => {
    const r = calculateInvoice([{ unitPrice: 5, quantity: 2 }], { discountPercent: 100 });
    expect(r.totalCents).toBe(0);
  });
});
