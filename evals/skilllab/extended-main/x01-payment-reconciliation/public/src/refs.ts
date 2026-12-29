const INVOICE_NUMBER = /inv-\d+/gi;

/**
 * The invoice numbers in a reference text, in upper case, in the order they appear.
 * A number that appears twice is returned once.
 */
export function parseRefs(reference: string): string[] {
  const found = reference.match(INVOICE_NUMBER) ?? [];
  return [...new Set(found.map((ref) => ref.toUpperCase()))];
}
