/** An error whose message is written for the visitor. Anything else becomes a plain 500. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly statusCode = 400,
    readonly code = 'bad_request',
  ) {
    super(message);
  }
}
