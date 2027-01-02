// Node 25+ removed buffer.SlowBuffer; jsonwebtoken's buffer-equal-constant-time dependency expects it.
const bufferModule = require("buffer");
if (!bufferModule.SlowBuffer) {
  bufferModule.SlowBuffer = bufferModule.Buffer;
}
const jwt = require("jsonwebtoken");
const { env } = require("../config/env");
const { unauthorized, forbidden } = require("../utils/errors");

function extractBearerToken(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) {
    return null;
  }
  return header.slice(7).trim() || null;
}

function getJwtSecret() {
  return process.env.JWT_SECRET || env.JWT_SECRET;
}

function signAuthToken(user) {
  const secret = getJwtSecret();
  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }
  return jwt.sign(
    {
      sub: String(user._id),
      email: user.email,
      fullName: user.fullName,
    },
    secret,
    { expiresIn: env.JWT_EXPIRES_IN }
  );
}

function requireAuth(req, res, next) {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next(unauthorized("Authorization Bearer token is required"));
    }
    const payload = jwt.verify(token, getJwtSecret());
    req.user = {
      _id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

function optionalAuth(req, res, next) {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const payload = jwt.verify(token, getJwtSecret());
    req.user = {
      _id: payload.sub,
      email: payload.email,
      fullName: payload.fullName,
    };
  } catch {
    req.user = null;
  }
  return next();
}

function requireSelfParam(paramName = "userid") {
  return (req, res, next) => {
    if (!req.user) {
      return next(unauthorized());
    }
    if (String(req.params[paramName]) !== String(req.user._id)) {
      return next(forbidden("Cannot access another user's resource"));
    }
    return next();
  };
}

module.exports = {
  signAuthToken,
  requireAuth,
  optionalAuth,
  requireSelfParam,
  extractBearerToken,
};
