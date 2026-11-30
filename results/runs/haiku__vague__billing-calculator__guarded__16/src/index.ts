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

/** An exact decimal value: n / 10^scale. */
type Decimal = { n: bigint; scale: number };

/**
 * Converts a finite, non-negative JS number into an exact decimal using the
 * shortest representation it prints as (so 8.25 becomes 825 / 10^2, not a binary approximation).
 */
function toDecimal(x: number, name: string): Decimal {
  if (!Number.isFinite(x) || x < 0) {
    throw new RangeError(`${name} must be a finite, non-negative number`);
  }
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/.exec(String(x));
  if (!m) {
    throw new RangeError(`${name} could not be parsed exactly`);
  }
  const intPart = m[1];
  const fracPart = m[2] ?? '';
  const exp = m[3] ? Number(m[3]) : 0;
  let digits = intPart + fracPart;
  let scale = fracPart.length - exp;
  if (scale < 0) {
    digits += '0'.repeat(-scale);
    scale = 0;
  }
  return { n: BigInt(digits), scale };
}

/** Integer division of non-negative values, rounding half up. */
function divRoundHalfUp(num: bigint, den: bigint): bigint {
  return (2n * num + den) / (2n * den);
}

function toSafeNumber(value: bigint, name: string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result)) {
    throw new RangeError(`${name} is out of the supported range`);
  }
  return result;
}

function validateItem(item: LineItem, index: number): void {
  if (typeof item !== 'object' || item === null) {
    throw new RangeError(`items[${index}] must be an object`);
  }
  if (!Number.isInteger(item.quantity) || item.quantity < 0) {
    throw new RangeError(`items[${index}].quantity must be a non-negative integer`);
  }
  if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
    throw new RangeError(`items[${index}].unitPrice must be a finite, non-negative number`);
  }
  if (item.taxRatePercent !== undefined) {
    if (!Number.isFinite(item.taxRatePercent) || item.taxRatePercent < 0) {
      throw new RangeError(`items[${index}].taxRatePercent must be a finite, non-negative number`);
    }
  }
}

/**
 * Computes an invoice in whole cents.
 *
 * For each line: the subtotal is unitPrice × quantity in cents; the discount
 * (rounded half up to the cent) is taken from the line; tax (rounded half up to
 * the cent) is charged on the discounted line. Line results are then summed.
 */
export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  if (!Array.isArray(items)) {
    throw new RangeError('items must be an array');
  }
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }

  const discountPercent = options.discountPercent ?? 0;
  if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
    throw new RangeError('discountPercent must be between 0 and 100');
  }
  const discount = toDecimal(discountPercent, 'discountPercent');

  let subtotalCents = 0n;
  let discountCents = 0n;
  let taxCents = 0n;

  items.forEach((item, index) => {
    validateItem(item, index);

    const price = toDecimal(item.unitPrice, `items[${index}].unitPrice`);
    if (price.scale > 2) {
      throw new RangeError(`items[${index}].unitPrice must have at most 2 decimal places`);
    }
    // Price in cents: price.n / 10^price.scale * 100 is an integer because scale <= 2.
    const unitCents = price.n * 10n ** BigInt(2 - price.scale);
    const lineSubtotal = unitCents * BigInt(item.quantity);

    // Discount = lineSubtotal * d / 100, with d = discount.n / 10^discount.scale.
    const discountDen = 100n * 10n ** BigInt(discount.scale);
    const lineDiscount = divRoundHalfUp(lineSubtotal * discount.n, discountDen);
    const net = lineSubtotal - lineDiscount;

    // Tax = net * r / 100, with r = taxRatePercent.
    const rate = toDecimal(item.taxRatePercent ?? 0, `items[${index}].taxRatePercent`);
    const taxDen = 100n * 10n ** BigInt(rate.scale);
    const lineTax = divRoundHalfUp(net * rate.n, taxDen);

    subtotalCents += lineSubtotal;
    discountCents += lineDiscount;
    taxCents += lineTax;
  });

  const totalCents = subtotalCents - discountCents + taxCents;

  return {
    subtotalCents: toSafeNumber(subtotalCents, 'subtotalCents'),
    discountCents: toSafeNumber(discountCents, 'discountCents'),
    taxCents: toSafeNumber(taxCents, 'taxCents'),
    totalCents: toSafeNumber(totalCents, 'totalCents'),
  };
}
