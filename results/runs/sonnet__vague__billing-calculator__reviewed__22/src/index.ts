export type LineItem = {
  /** Dollars, at most 2 decimal places. */
  unitPrice: number;
  quantity: number;
  /** Example: 8.25 means 8.25%. Default 0. */
  taxRatePercent?: number;
};

export type InvoiceOptions = {
  /** 0 to 100. Default 0. */
  discountPercent?: number;
};

export type Invoice = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
};

/** Convert a number with at most `decimals` decimal places to an integer scaled by 10^decimals. */
function scaleDecimal(x: unknown, name: string, min: number, max: number, decimals: number): bigint {
  if (typeof x !== 'number' || !Number.isFinite(x) || x < min || x > max) {
    throw new RangeError(`${name} must be a finite number between ${min} and ${max}`);
  }
  const f = 10 ** decimals;
  const s = Math.round(x * f);
  if (Math.abs(x * f - s) > 1e-6) {
    throw new RangeError(`${name} must have at most ${decimals} decimal places`);
  }
  return BigInt(s);
}

/** Round-half-up division for non-negative values. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discountBp = scaleDecimal(options.discountPercent ?? 0, 'discountPercent', 0, 100, 4);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = scaleDecimal(item.unitPrice, 'unitPrice', 0, Number.MAX_SAFE_INTEGER / 100, 2);
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxBp = scaleDecimal(item.taxRatePercent ?? 0, 'taxRatePercent', 0, 1000, 4);

    const base = price * BigInt(q);
    const lineDiscount = divRound(base * discountBp, 1000000n);
    const taxable = base - lineDiscount;
    subtotal += base;
    discount += lineDiscount;
    tax += divRound(taxable * taxBp, 1000000n);
  }

  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  if (!Number.isSafeInteger(out.totalCents) || !Number.isSafeInteger(out.subtotalCents)) {
    throw new RangeError('invoice amount too large');
  }
  return out;
}
