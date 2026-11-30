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

// Percentages are held as integers in units of 0.0001% (4 decimals); divisor = 100 * 10^4.
const PCT_DECIMALS = 4;
const PCT_DIVISOR = 1000000n;

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('invalid options');

  const discountPercent = options.discountPercent ?? 0;
  if (typeof discountPercent === 'number' && discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discountScaled = toScaled(discountPercent, 'discountPercent', PCT_DECIMALS);

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 'unitPrice', 2);
    const quantity = item.quantity;
    if (!Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const taxScaled = toScaled(item.taxRatePercent ?? 0, 'taxRatePercent', PCT_DECIMALS);

    const line = price * BigInt(quantity);
    const lineDiscount = roundDiv(line * discountScaled, PCT_DIVISOR);
    const net = line - lineDiscount;
    subtotalCents += line;
    discountCents += lineDiscount;
    taxCents += roundDiv(net * taxScaled, PCT_DIVISOR);
  }

  const toNumber = (v: bigint): number => {
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
    return Number(v);
  };
  return {
    subtotalCents: toNumber(subtotalCents),
    discountCents: toNumber(discountCents),
    taxCents: toNumber(taxCents),
    totalCents: toNumber(subtotalCents - discountCents + taxCents),
  };
}

/** Convert a decimal number to an exact bigint with `decimals` implied decimal places. */
function toScaled(value: unknown, name: string, decimals: number): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  if (value >= 1e15) throw new RangeError(`${name} is too large`);
  const text = value.toFixed(8).replace(/0+$/, '').replace(/\.$/, '');
  const [whole, frac = ''] = text.split('.');
  if (frac.length > decimals) throw new RangeError(`${name} has too many decimal places`);
  return BigInt(whole + frac.padEnd(decimals, '0'));
}

/** Integer division rounding half up (non-negative operands). */
function roundDiv(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}
