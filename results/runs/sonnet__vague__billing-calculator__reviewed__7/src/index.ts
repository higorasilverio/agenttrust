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

const SCALE = 6;
const PCT_DEN = 100n * 10n ** BigInt(SCALE);

/** Converts a finite number with at most `decimals` decimals to a BigInt scaled by 10^decimals. */
function toScaled(x: unknown, decimals: number, name: string): bigint {
  if (typeof x !== 'number' || !Number.isFinite(x)) throw new RangeError(`${name} must be a finite number`);
  const fixed = x.toFixed(decimals);
  if (Number(fixed) !== x) throw new RangeError(`${name} has more than ${decimals} decimal places`);
  const neg = fixed.startsWith('-');
  const v = BigInt(fixed.replace('-', '').replace('.', ''));
  return neg ? -v : v;
}

/** Round-half-up of num/den for non-negative num, positive den. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

/**
 * Exact invoice calculation in whole cents. Quantity must be a non-negative integer,
 * prices and tax rates non-negative, discount within 0..100. Throws RangeError otherwise.
 * Discount is applied per line before tax; each line's discount and tax round half up.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) throw new RangeError('items must be an array');
  if (options === null || typeof options !== 'object') throw new RangeError('options must be an object');
  const discount = toScaled(options.discountPercent ?? 0, SCALE, 'discountPercent');
  if (discount < 0n || discount > PCT_DEN) throw new RangeError('discountPercent must be between 0 and 100');

  let subtotal = 0n;
  let discountTotal = 0n;
  let tax = 0n;
  for (const item of items) {
    if (item === null || typeof item !== 'object') throw new RangeError('invalid line item');
    const price = toScaled(item.unitPrice, 2, 'unitPrice');
    if (price < 0n) throw new RangeError('unitPrice must not be negative');
    const q = item.quantity;
    if (typeof q !== 'number' || !Number.isSafeInteger(q) || q < 0) {
      throw new RangeError('quantity must be a non-negative integer');
    }
    const rate = toScaled(item.taxRatePercent ?? 0, SCALE, 'taxRatePercent');
    if (rate < 0n) throw new RangeError('taxRatePercent must not be negative');

    const gross = price * BigInt(q);
    // The discounted line amount is what rounds half up to the cent.
    const net = divRoundHalfUp(gross * (PCT_DEN - discount), PCT_DEN);
    const lineDiscount = gross - net;
    subtotal += gross;
    discountTotal += lineDiscount;
    tax += divRoundHalfUp(net * rate, PCT_DEN);
  }
  const total = subtotal - discountTotal + tax;
  const out = [subtotal, discountTotal, tax, total].map((v) => {
    if (v > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('amount too large');
    return Number(v);
  });
  return { subtotalCents: out[0], discountCents: out[1], taxCents: out[2], totalCents: out[3] };
}
