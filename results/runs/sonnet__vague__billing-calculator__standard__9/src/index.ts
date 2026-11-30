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

/** Exact decimal representation of a finite number: value = num / 10^scale. */
function toDecimal(n: number): { num: bigint; scale: number } {
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(String(n));
  if (!m) throw new RangeError(`Invalid number: ${n}`);
  const frac = m[3] ?? '';
  let num = BigInt(m[2] + frac);
  let scale = frac.length - Number(m[4] ?? 0);
  if (scale < 0) {
    num *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { num: m[1] ? -num : num, scale };
}

/** Round-half-up of a non-negative n/d. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function checkNonNegative(n: unknown, name: string): asserts n is number {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) {
    throw new RangeError(`${name} must be a finite number >= 0`);
  }
}

/** Percent as an exact fraction [num, den] of the whole (percent / 100). */
function percentFraction(p: number): [bigint, bigint] {
  const { num, scale } = toDecimal(p);
  return [num, 100n * 10n ** BigInt(scale)];
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  checkNonNegative(discountPercent, 'discountPercent');
  if (discountPercent > 100) throw new RangeError('discountPercent must be <= 100');
  const [dn, dd] = percentFraction(discountPercent);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('Invalid line item');
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    checkNonNegative(unitPrice, 'unitPrice');
    checkNonNegative(quantity, 'quantity');
    checkNonNegative(rate, 'taxRatePercent');
    if (!Number.isInteger(quantity)) throw new RangeError('quantity must be an integer');

    const price = toDecimal(unitPrice);
    const centsScale = 10n ** BigInt(price.scale);
    const centsNum = price.num * 100n;
    if (centsNum % centsScale !== 0n) {
      throw new RangeError('unitPrice must have at most 2 decimal places');
    }
    const lineCents = (centsNum / centsScale) * BigInt(quantity);

    const lineDiscount = divRound(lineCents * dn, dd);
    const discounted = lineCents - lineDiscount;
    const [tn, td] = percentFraction(rate);
    const lineTax = divRound(discounted * tn, td);

    subtotal += lineCents;
    discount += lineDiscount;
    tax += lineTax;
  }

  const out: Invoice = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  for (const v of Object.values(out)) {
    if (!Number.isSafeInteger(v)) throw new RangeError('Invoice amount too large');
  }
  return out;
}
