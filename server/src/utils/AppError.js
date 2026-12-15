// An error we throw on purpose, with an HTTP status code and optional
// per-field messages (so the frontend can show inline validation).
class AppError extends Error {
  constructor(message, statusCode = 500, fieldErrors = null) {
    super(message);
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
    this.isOperational = true;
  }
}

module.exports = AppError;
