const { ZodError } = require("zod");
const { AppError } = require("../utils/errors");

function formatErrorBody(code, message, details) {
  const error = { code, message };
  if (details !== undefined) {
    error.details = details;
  }
  return { error };
}

function notFoundHandler(req, res) {
  res
    .status(404)
    .json(formatErrorBody("ROUTE_NOT_FOUND", `Route ${req.method} ${req.originalUrl} not found`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    return res
      .status(err.statusCode)
      .json(formatErrorBody(err.code, err.message, err.details));
  }

  if (err instanceof ZodError) {
    return res.status(400).json(
      formatErrorBody(
        "VALIDATION_ERROR",
        "Request validation failed",
        err.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        }))
      )
    );
  }

  if (err && err.name === "CastError") {
    return res
      .status(400)
      .json(formatErrorBody("INVALID_ID", `Invalid ${err.path || "identifier"}`));
  }

  if (err && err.code === 11000) {
    return res
      .status(409)
      .json(formatErrorBody("DUPLICATE_KEY", "Resource already exists"));
  }

  if (err && err.name === "JsonWebTokenError") {
    return res
      .status(401)
      .json(formatErrorBody("INVALID_TOKEN", "Invalid authentication token"));
  }

  if (err && err.name === "TokenExpiredError") {
    return res
      .status(401)
      .json(formatErrorBody("TOKEN_EXPIRED", "Authentication token expired"));
  }

  if (err && err.type === "entity.parse.failed") {
    return res
      .status(400)
      .json(formatErrorBody("INVALID_JSON", "Malformed JSON request body"));
  }

  console.error("Unhandled API error:", err);
  return res
    .status(500)
    .json(formatErrorBody("INTERNAL_ERROR", "An unexpected error occurred"));
}

module.exports = { errorHandler, notFoundHandler, formatErrorBody };
