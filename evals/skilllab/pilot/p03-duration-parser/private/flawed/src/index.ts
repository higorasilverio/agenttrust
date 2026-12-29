const UNIT_MS: Record<string, number> = { d: 86_400_000, h: 3_600_000, m: 60_000, s: 1_000, ms: 1 };

// Flawed: picks every "number unit" pair it can find and adds them up.
// Junk between parts, wrong order, repeated units and big totals are all accepted.
export function parseDuration(text: string): number {
  let total = 0;
  for (const found of text.matchAll(/(\d+)\s*(ms|d|h|m|s)/gi)) total += Number(found[1]) * (UNIT_MS[found[2]!.toLowerCase()] ?? 0);
  return total;
}
