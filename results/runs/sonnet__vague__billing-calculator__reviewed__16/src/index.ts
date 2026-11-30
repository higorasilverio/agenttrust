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

type Decimal = { m: bigint; scale: number };

/** Parses a finite number into an exact decimal: value = m / 10^scale. */
function toDecimal(n: number, name: string): Decimal {
  if (typeof n !== 'number' || !Number.isFinite(n)) {
    throw new RangeError(`${name} must be a finite number`);
  }
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(n));
  if (!match) throw new RangeError(`${name} is invalid`);
  const sign = match[1];
  const int = match[2];
  const frac = match[3] ?? '';
  const exp = match[4] ?? '0';
  let digits = int + frac;
  let scale = frac.length - Number(exp);
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { m: BigInt(digits) * (sign ? -1n : 1n), scale };
}

/** Round half up for non-negative n and positive d. */
function divRound(n: bigint, d: bigint): bigint {
  return (2n * n + d) / (2n * d);
}

function percentOf(amount: bigint, pct: Decimal): bigint {
  return divRound(amount * pct.m, 100n * 10n ** BigInt(pct.scale));
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const discount = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  if (discount.m < 0n || discount.m > 100n * 10n ** BigInt(discount.scale)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDecimal(item.unitPrice, 'unitPrice');
    if (price.m < 0n) throw new RangeError('unitPrice must not be negative');
    if (price.scale > 2) throw new RangeError('unitPrice has more than 2 decimal places');
    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate.m < 0n) throw new RangeError('taxRatePercent must not be negative');

    const cents = price.m * 10n ** BigInt(2 - price.scale);
    const base = cents * BigInt(item.quantity);
    // The discounted line amount is what gets rounded half up to the cent.
    const denom = 100n * 10n ** BigInt(discount.scale);
    const net = divRound(base * (denom - discount.m), denom);
    subtotal += base;
    discountTotal += base - net;
    tax += percentOf(net, rate);
  }

  const total = subtotal - discountTotal + tax;
  if (total > BigInt(Number.MAX_SAFE_INTEGER) || subtotal > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError('invoice amount too large');
  }
  return {
    subtotalCents: Number(subtotal),
    discountCents: Number(discountTotal),
    taxCents: Number(tax),
    totalCents: Number(total),
  };
}
