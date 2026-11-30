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

function toScaled(value: number, decimals: number, name: string): bigint {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const factor = 10 ** decimals;
  const scaled = Math.round(value * factor);
  if (Math.abs(value * factor - scaled) > 1e-6) {
    throw new RangeError(`${name} has too many decimal places`);
  }
  return BigInt(scaled);
}

/** Exact decimal value of a non-negative number's shortest string form: int / 10^scale. */
function toDecimal(value: number, name: string): { int: bigint; scale: number } {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    throw new RangeError(`${name} must be a finite non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(value.toString());
  if (!m) throw new RangeError(`${name} is not a valid number`);
  const frac = m[2] ?? '';
  let int = BigInt(m[1] + frac);
  let scale = frac.length - Number(m[3] ?? 0);
  if (scale < 0) {
    int *= 10n ** BigInt(-scale);
    scale = 0;
  }
  return { int, scale };
}

/** Round-half-up of num/den for non-negative num, positive den. */
function divRound(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function toSafeNumber(v: bigint): number {
  if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Amount too large');
  return Number(v);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const disc = toDecimal(options.discountPercent ?? 0, 'discountPercent');
  const discDen = 100n * 10n ** BigInt(disc.scale);
  if (disc.int > discDen) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discount = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 2, 'unitPrice');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toDecimal(item.taxRatePercent ?? 0, 'taxRatePercent');
    const rateDen = 100n * 10n ** BigInt(rate.scale);

    const gross = price * BigInt(q);
    const net = divRound(gross * (discDen - disc.int), discDen);
    const lineTax = divRound(net * rate.int, rateDen);
    subtotal += gross;
    discount += gross - net;
    tax += lineTax;
  }
  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discount),
    taxCents: toSafeNumber(tax),
    totalCents: toSafeNumber(subtotal - discount + tax),
  };
}
