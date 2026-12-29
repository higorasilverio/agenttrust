/** The `cursor` of a list request cannot be decoded. */
export class InvalidCursorError extends Error {
  constructor(cursor: string) {
    super(`invalid cursor: ${cursor}`);
    this.name = 'InvalidCursorError';
  }
}

/** The `limit` of a list request is not a whole number of 1 or more. */
export class InvalidLimitError extends Error {
  constructor(limit: number) {
    super(`invalid limit: ${limit}`);
    this.name = 'InvalidLimitError';
  }
}
