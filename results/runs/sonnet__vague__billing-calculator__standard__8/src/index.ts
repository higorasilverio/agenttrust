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

/** Parse a percentage into an exact fraction numerator/denominator (BigInt). */
function percentToFraction(value: number): { num: bigint; den: bigint } {
  let str = value.toString();
  if (/e/i.test(str)) str = value.toFixed(20).replace(/0+$/, '').replace(/\.$/, '');
  const [int, frac = ''] = str.split('.');
  return { num: BigInt(int + frac), den: 10n ** BigInt(frac.length) * 100n };
}

/** Round-half-up of (a * num / den) for non-negative values. */
function mulDivRound(a: bigint, num: bigint, den: bigint): bigint {
  return (2n * a * num + den) / (2n * den);
}

function checkPercent(value: number | undefined, name: string): number {
  const v = value ?? 0;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0) {
    throw new RangeError(`${name} must be a non-negative finite number`);
  }
  return v;
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = checkPercent(options?.discountPercent, 'discountPercent');
  if (discountPercent > 100) throw new RangeError('discountPercent must be between 0 and 100');
  const disc = percentToFraction(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (!item || typeof item !== 'object') throw new RangeError('invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError('unitPrice must be a non-negative finite number');
    }
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(unitPrice * 100 - priceCents) > 1e-6) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = percentToFraction(checkPercent(item.taxRatePercent, 'taxRatePercent'));

    const line = BigInt(priceCents) * BigInt(quantity);
    const lineDiscount = mulDivRound(line, disc.num, disc.den);
    const net = line - lineDiscount;
    subtotal += line;
    discount += lineDiscount;
    tax += mulDivRound(net, rate.num, rate.den);
  }

  const total = subtotal - discount + tax;
  const out = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
  if (!Number.isSafeInteger(out.totalCents) || !Number.isSafeInteger(out.subtotalCents)) {
    throw new RangeError('invoice amount too large');
  }
  return out;
}
