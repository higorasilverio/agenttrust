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

/** Exact decimal representation of a finite number: value = int / 10^scale. */
function toDecimal(n: number): { int: bigint; scale: number } {
  let str = n.toString();
  if (/e/i.test(str)) str = n.toFixed(20).replace(/0+$/, '');
  const [whole, frac = ''] = str.split('.');
  return { int: BigInt(whole + frac), scale: frac.length };
}

/** round(num / den) with ties rounding up; num >= 0, den > 0. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/** round(cents * percent / 100), half up, exactly. */
function percentOf(cents: bigint, percent: number): bigint {
  const { int, scale } = toDecimal(percent);
  return divRoundHalfUp(cents * int, 100n * 10n ** BigInt(scale));
}

function requireNumber(value: unknown, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
  return value;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = requireNumber(options?.discountPercent ?? 0, 'discountPercent');
  if (discountPercent > 100) throw new RangeError('discountPercent must be at most 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    const unitPrice = requireNumber(item?.unitPrice, 'unitPrice');
    const price = toDecimal(unitPrice);
    if (price.scale > 2) throw new RangeError('unitPrice must have at most 2 decimal places');
    const quantity = requireNumber(item.quantity, 'quantity');
    if (!Number.isInteger(quantity)) throw new RangeError('quantity must be an integer');
    const taxRate = requireNumber(item.taxRatePercent ?? 0, 'taxRatePercent');

    const unitCents = price.int * 10n ** BigInt(2 - price.scale);
    const lineCents = unitCents * BigInt(quantity);
    const lineDiscount = percentOf(lineCents, discountPercent);
    const lineTax = percentOf(lineCents - lineDiscount, taxRate);

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
}
