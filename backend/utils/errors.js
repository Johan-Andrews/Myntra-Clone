class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const badRequest = (message, code = "BAD_REQUEST", details) =>
  new AppError(400, code, message, details);

const unauthorized = (message = "Authentication required", code = "UNAUTHORIZED") =>
  new AppError(401, code, message);

const forbidden = (message = "You do not have permission to access this resource", code = "FORBIDDEN") =>
  new AppError(403, code, message);

const notFound = (message = "Resource not found", code = "NOT_FOUND") =>
  new AppError(404, code, message);

const conflict = (message, code = "CONFLICT", details) =>
  new AppError(409, code, message, details);

const tooManyRequests = (message = "Too many requests", code = "RATE_LIMITED") =>
  new AppError(429, code, message);

module.exports = {
  AppError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  tooManyRequests,
};
