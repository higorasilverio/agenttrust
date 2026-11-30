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

/** Decimal number -> integer scaled by 10^maxDecimals, via exact decimal digits (no float math). */
function toScaled(n: number, maxDecimals: number): bigint {
  if (!(Math.abs(n) < 1e15)) throw new RangeError('Number out of range: ' + n);
  const [int, frac] = n.toFixed(maxDecimals + 6).split('.');
  if (/[1-9]/.test(frac.slice(maxDecimals))) {
    throw new RangeError('Too many decimal places: ' + n);
  }
  return BigInt(int + frac.slice(0, maxDecimals));
}

/** round(num / den) with halves rounding up; num >= 0, den > 0. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function check(cond: boolean, msg: string): void {
  if (!cond) throw new RangeError(msg);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  check(Array.isArray(items), 'items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  check(Number.isFinite(discountPercent) && discountPercent >= 0 && discountPercent <= 100, 'invalid discountPercent');
  const discountScaled = toScaled(discountPercent, 4); // percent * 10^4

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    check(item != null && typeof item === 'object', 'invalid item');
    const { unitPrice, quantity, taxRatePercent = 0 } = item;
    check(Number.isFinite(unitPrice) && unitPrice >= 0, 'invalid unitPrice');
    check(Number.isSafeInteger(quantity) && quantity >= 0, 'invalid quantity');
    check(Number.isFinite(taxRatePercent) && taxRatePercent >= 0, 'invalid taxRatePercent');

    const line = toScaled(unitPrice, 2) * BigInt(quantity); // cents
    const lineDiscount = divRoundHalfUp(line * discountScaled, 1_000_000n);
    const net = line - lineDiscount;
    const lineTax = divRoundHalfUp(net * toScaled(taxRatePercent, 4), 1_000_000n);
    subtotal += line;
    discount += lineDiscount;
    tax += lineTax;
  }
  const total = subtotal - discount + tax;
  check(total <= BigInt(Number.MAX_SAFE_INTEGER), 'invoice too large');
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discount),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
