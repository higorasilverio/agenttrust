/** Subject line of the digest email. The mailer job calls this. */
export function digestSubject(itemCount: number, moreCount: number): string {
  const total = itemCount + moreCount;
  if (total === 0) return 'Nothing new today';
  return total === 1 ? '1 update for you' : `${total} updates for you`;
}
