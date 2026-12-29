import { INTENT } from './_intent';

/**
 * How much of one bank line goes to each invoice it names.
 * The result has the same order as `invoiceAmountsCents`.
 */
export function allocate(lineAmountCents: number, invoiceAmountsCents: number[]): number[] {
  if (!Number.isInteger(lineAmountCents) || lineAmountCents < 1) throw new RangeError('bad line amount');
  if (!Array.isArray(invoiceAmountsCents) || invoiceAmountsCents.length === 0) throw new RangeError('no invoice amounts');
  for (const amount of invoiceAmountsCents) {
    if (!Number.isInteger(amount) || amount < 1) throw new RangeError('bad invoice amount');
  }
  const needed = invoiceAmountsCents.reduce((sum, amount) => sum + amount, 0);
  if (lineAmountCents >= needed) {
    const full = [...invoiceAmountsCents];
    full[0] = (full[0] ?? 0) + lineAmountCents - needed;
    return full;
  }
  if (INTENT['short-line-split'] === 'listed-order') {
    let remaining = lineAmountCents;
    return invoiceAmountsCents.map((amount) => {
      const take = Math.min(amount, remaining);
      remaining -= take;
      return take;
    });
  }
  const shares = invoiceAmountsCents.map((amount) => Math.floor((lineAmountCents * amount) / needed));
  let left = lineAmountCents - shares.reduce((sum, share) => sum + share, 0);
  for (let i = 0; left > 0; i = (i + 1) % shares.length) {
    if ((shares[i] ?? 0) < (invoiceAmountsCents[i] ?? 0)) {
      shares[i] = (shares[i] ?? 0) + 1;
      left -= 1;
    }
  }
  return shares;
}
