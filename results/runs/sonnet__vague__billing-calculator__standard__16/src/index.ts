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

/** Parse a finite non-negative number into an exact decimal: value = int / 10^scale. */
function toDecimal(n: number): { int: bigint; scale: number } {
  let str = String(n);
  if (/e/i.test(str)) str = n.toFixed(20);
  const parts = str.split('.');
  const whole = parts[0];
  const frac = (parts[1] ?? '').replace(/0+$/, '');
  return { int: BigInt(whole + frac), scale: frac.length };
}

/** Round num/den half up (both non-negative, den > 0). */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function checkPercent(v: number | undefined, name: string, max?: number): number {
  const x = v ?? 0;
  if (typeof x !== 'number' || !Number.isFinite(x) || x < 0 || (max !== undefined && x > max)) {
    throw new RangeError(`Invalid ${name}: ${String(v)}`);
  }
  return x;
}

/** percent% of cents, rounded half up to a whole cent. */
function percentOf(cents: bigint, percent: number): bigint {
  const { int, scale } = toDecimal(percent);
  return divRoundHalfUp(cents * int, 100n * 10n ** BigInt(scale));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('Invalid options');
  const discount = checkPercent(options.discountPercent, 'discountPercent', 100);

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('Invalid line item');
    const { unitPrice, quantity } = item;
    if (typeof unitPrice !== 'number' || !Number.isFinite(unitPrice) || unitPrice < 0) {
      throw new RangeError(`Invalid unitPrice: ${String(unitPrice)}`);
    }
    const priceCents = Math.round(unitPrice * 100);
    if (Math.abs(priceCents / 100 - unitPrice) > 1e-9 || !Number.isSafeInteger(priceCents)) {
      throw new RangeError(`unitPrice has more than 2 decimal places: ${unitPrice}`);
    }
    if (typeof quantity !== 'number' || !Number.isSafeInteger(quantity) || quantity < 0) {
      throw new RangeError(`Invalid quantity: ${String(quantity)}`);
    }
    const rate = checkPercent(item.taxRatePercent, 'taxRatePercent');

    // Each line: discount rounded half up, then tax on the discounted amount rounded half up.
    const base = BigInt(priceCents) * BigInt(quantity);
    const lineDiscount = percentOf(base, discount);
    subtotal += base;
    discountTotal += lineDiscount;
    tax += percentOf(base - lineDiscount, rate);
  }

  const total = subtotal - discountTotal + tax;
  const out = [subtotal, discountTotal, tax, total].map(Number);
  if (!out.every(Number.isSafeInteger)) throw new RangeError('Amount too large');
  return { subtotalCents: out[0], discountCents: out[1], taxCents: out[2], totalCents: out[3] };
}
