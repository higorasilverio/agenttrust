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

/** Parse a finite number into an exact decimal: value = int / 10^scale. */
function toDecimal(n: unknown, name: string): { int: bigint; scale: number } {
  if (typeof n !== 'number' || !Number.isFinite(n)) throw new RangeError(`${name} must be a finite number`);
  const m = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(n.toString());
  if (!m) throw new RangeError(`${name} is out of supported range`);
  const frac = m[3] ?? '';
  const exp = m[4] ? Number(m[4]) : 0;
  let digits = m[2] + frac;
  let scale = frac.length - exp;
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { int: BigInt(digits) * (m[1] ? -1n : 1n), scale };
}

/** Integer division rounding half up (ties toward +infinity); den > 0. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  const q = num / den;
  const floor = num % den < 0n ? q - 1n : q;
  const rem = num - floor * den;
  return rem * 2n >= den ? floor + 1n : floor;
}

const pow10 = (n: number): bigint => 10n ** BigInt(n);

function toSafeNumber(v: bigint): number {
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount too large');
  return Number(v);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');

  const disc = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  if (disc.int < 0n || disc.int > 100n * pow10(disc.scale)) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discDen = 100n * pow10(disc.scale);
  const keepNum = discDen - disc.int;

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;

  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toDecimal(item.unitPrice, 'unitPrice');
    if (price.int < 0n) throw new RangeError('unitPrice must not be negative');
    if (price.scale > 2) throw new RangeError('unitPrice has more than 2 decimal places');
    const priceCents = price.int * pow10(2 - price.scale);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');
    if (rate.int < 0n) throw new RangeError('taxRatePercent must not be negative');

    const base = priceCents * BigInt(item.quantity);
    const discounted = divRoundHalfUp(base * keepNum, discDen);
    const lineTax = divRoundHalfUp(discounted * rate.int, 100n * pow10(rate.scale));

    subtotal += base;
    discount += base - discounted;
    tax += lineTax;
  }

  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discount),
    taxCents: toSafeNumber(tax),
    totalCents: toSafeNumber(subtotal - discount + tax),
  };
}
