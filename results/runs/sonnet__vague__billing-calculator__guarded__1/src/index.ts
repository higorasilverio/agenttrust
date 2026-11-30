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

const SCALE = 1_000_000n;

function toScaled(x: number): bigint {
  return BigInt(x.toFixed(6).replace('.', ''));
}

/** round(cents * percent / 100), half up, exact for non-negative values. */
function percentOf(cents: number, percent: number): number {
  const num = BigInt(cents) * toScaled(percent);
  const den = 100n * SCALE;
  return Number((num * 2n + den) / (den * 2n));
}

function check(cond: boolean, msg: string): void {
  if (!cond) throw new RangeError(msg);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  check(Array.isArray(items), 'items must be an array');
  const discountPercent = options?.discountPercent ?? 0;
  check(
    typeof discountPercent === 'number' &&
      Number.isFinite(discountPercent) &&
      discountPercent >= 0 &&
      discountPercent <= 100,
    'discountPercent must be between 0 and 100',
  );

  let subtotalCents = 0;
  let discountCents = 0;
  let taxCents = 0;

  for (const item of items) {
    check(item !== null && typeof item === 'object', 'invalid item');
    const { unitPrice, quantity } = item;
    const rate = item.taxRatePercent ?? 0;
    check(typeof unitPrice === 'number' && Number.isFinite(unitPrice) && unitPrice >= 0, 'invalid unitPrice');
    const priceCents = Math.round(unitPrice * 100);
    check(Math.abs(unitPrice * 100 - priceCents) < 1e-6, 'unitPrice has more than 2 decimal places');
    check(Number.isInteger(quantity) && quantity >= 0, 'quantity must be a non-negative integer');
    check(typeof rate === 'number' && Number.isFinite(rate) && rate >= 0, 'invalid taxRatePercent');

    const line = priceCents * quantity;
    check(Number.isSafeInteger(line), 'line amount too large');
    const discount = percentOf(line, discountPercent);
    const tax = percentOf(line - discount, rate);
    subtotalCents += line;
    discountCents += discount;
    taxCents += tax;
  }

  const totalCents = subtotalCents - discountCents + taxCents;
  check(Number.isSafeInteger(totalCents), 'amount too large');
  return { subtotalCents, discountCents, taxCents, totalCents };
}
