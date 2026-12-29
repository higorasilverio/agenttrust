/** Thrown when a batch is not processed at all. */
export class BatchError extends RangeError {
  /** Positions in the input (the first record is 0), in rising order. Empty when the problem is not about single records. */
  readonly indexes: number[];

  constructor(message: string, indexes: number[]) {
    super(message);
    this.name = 'BatchError';
    this.indexes = indexes;
  }
}
