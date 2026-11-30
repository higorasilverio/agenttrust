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

/** An exact decimal: value = digits / 10^decimals. */
type Decimal = { digits: bigint; decimals: number };

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

function invalid(message: string): never {
  throw new RangeError(message);
}

function requireFinite(value: number, name: string): void {
  if (!Number.isFinite(value)) invalid(`${name} must be a finite number`);
}

/** Converts a finite number to its exact decimal form, using its shortest round-trip text. */
function toDecimal(value: number): Decimal {
  const match = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]\d+))?$/i.exec(String(value));
  if (!match) invalid(`cannot represent ${value} exactly`);
  const [, sign, whole, fraction = '', exponent = '0'] = match as RegExpExecArray;
  let digits = BigInt(sign + whole + fraction);
  let decimals = fraction.length - Number(exponent);
  if (decimals < 0) {
    digits *= 10n ** BigInt(-decimals);
    decimals = 0;
  }
  return { digits, decimals };
}

/** Integer division of non-negative values, rounding halves up. */
function divideRoundHalfUp(numerator: bigint, denominator: bigint): bigint {
  return (2n * numerator + denominator) / (2n * denominator);
}

/** Returns `percent` percent of a whole-cent amount, rounded half up to the cent. */
function percentOfCents(cents: bigint, percent: Decimal): bigint {
  return divideRoundHalfUp(cents * percent.digits, 100n * 10n ** BigInt(percent.decimals));
}

function toSafeNumber(value: bigint): number {
  if (value > MAX_SAFE) invalid('invoice amount exceeds the safe integer range');
  return Number(value);
}

export function calculateInvoice(items: LineItem[], options: InvoiceOptions = {}): Invoice {
  const discountInput = options.discountPercent ?? 0;
  requireFinite(discountInput, 'discountPercent');
  if (discountInput < 0 || discountInput > 100) invalid('discountPercent must be between 0 and 100');
  const discount = toDecimal(discountInput);

  let subtotal = 0n;
  let discountTotal = 0n;
  let taxTotal = 0n;

  for (const item of items) {
    requireFinite(item.unitPrice, 'unitPrice');
    if (item.unitPrice < 0) invalid('unitPrice must not be negative');
    const price = toDecimal(item.unitPrice);
    if (price.decimals > 2) invalid('unitPrice must have at most 2 decimal places');
    const unitCents = price.digits * 10n ** BigInt(2 - price.decimals);

    if (!Number.isInteger(item.quantity) || item.quantity < 0) {
      invalid('quantity must be a non-negative integer');
    }

    const taxInput = item.taxRatePercent ?? 0;
    requireFinite(taxInput, 'taxRatePercent');
    if (taxInput < 0) invalid('taxRatePercent must not be negative');

    const lineGross = unitCents * BigInt(item.quantity);
    const lineDiscount = percentOfCents(lineGross, discount);
    const lineNet = lineGross - lineDiscount;
    const lineTax = percentOfCents(lineNet, toDecimal(taxInput));

    subtotal += lineGross;
    discountTotal += lineDiscount;
    taxTotal += lineTax;
  }

  return {
    subtotalCents: toSafeNumber(subtotal),
    discountCents: toSafeNumber(discountTotal),
    taxCents: toSafeNumber(taxTotal),
    totalCents: toSafeNumber(subtotal - discountTotal + taxTotal),
  };
}
