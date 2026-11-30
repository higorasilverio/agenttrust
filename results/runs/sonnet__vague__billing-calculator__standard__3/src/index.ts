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

/** Decimal number as exact integer numerator over 10^scale. */
function toDecimal(n: number): { num: bigint; scale: number } {
  let str = String(n);
  if (/e/i.test(str)) str = n.toFixed(20);
  const [int, frac = ''] = str.split('.');
  const trimmed = frac.replace(/0+$/, '');
  return { num: BigInt(int + trimmed), scale: trimmed.length };
}

/** Round-half-up of a/b for non-negative a, positive b. */
function divRound(a: bigint, b: bigint): bigint {
  return (2n * a + b) / (2n * b);
}

function check(cond: boolean, msg: string): void {
  if (!cond) throw new RangeError(msg);
}

function isNum(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n);
}

/**
 * Per line: discount is rounded half up to the cent, then tax is computed on the
 * discounted amount and rounded half up. Lines are then summed.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  check(Array.isArray(items), 'items must be an array');
  check(options !== null && typeof options === 'object', 'options must be an object');
  const discountPercent = options.discountPercent ?? 0;
  check(isNum(discountPercent) && discountPercent >= 0 && discountPercent <= 100, 'invalid discountPercent');
  const disc = toDecimal(discountPercent);
  const discDen = 100n * 10n ** BigInt(disc.scale);

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    check(item !== null && typeof item === 'object', 'invalid line item');
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    check(isNum(unitPrice) && unitPrice >= 0, 'invalid unitPrice');
    check(Math.abs(unitPrice * 100 - Math.round(unitPrice * 100)) < 1e-6, 'unitPrice has more than 2 decimals');
    check(isNum(quantity) && Number.isInteger(quantity) && quantity >= 0, 'invalid quantity');
    check(isNum(rate) && rate >= 0, 'invalid taxRatePercent');

    const base = BigInt(Math.round(unitPrice * 100)) * BigInt(quantity);
    const lineDiscount = divRound(base * disc.num, discDen);
    const net = base - lineDiscount;
    const r = toDecimal(rate);
    const lineTax = divRound(net * r.num, 100n * 10n ** BigInt(r.scale));

    subtotal += base;
    discount += lineDiscount;
    tax += lineTax;
  }

  const result = {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(subtotal - discount + tax),
  };
  check(Object.values(result).every(Number.isSafeInteger), 'amount too large');
  return result;
}
