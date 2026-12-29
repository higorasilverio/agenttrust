export type ApiErrorCode = 'invalid_query' | 'conflict';

/**
 * The one error type of this API. The gateway turns `code` into an HTTP status.
 * An error of any other type becomes a 500 and wakes up the person on call.
 */
export class ApiError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}
