const bcrypt = require("bcryptjs");
const User = require("../models/User");
const { signAuthToken } = require("../middleware/auth");
const { conflict, unauthorized } = require("../utils/errors");

function sanitizeUser(userDoc) {
  const obj = typeof userDoc.toObject === "function" ? userDoc.toObject() : { ...userDoc };
  delete obj.password;
  return {
    ...obj,
    name: obj.fullName,
  };
}

async function signup({ fullName, email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw conflict("An account with this email already exists", "EMAIL_EXISTS");
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const user = await User.create({
    fullName: fullName.trim(),
    email: normalizedEmail,
    password: hashedPassword,
  });

  const token = signAuthToken(user);
  return { user: sanitizeUser(user), token };
}

async function login({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });
  if (!user) {
    throw unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw unauthorized("Invalid email or password", "INVALID_CREDENTIALS");
  }

  const token = signAuthToken(user);
  return { user: sanitizeUser(user), token };
}

async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw unauthorized("User not found", "USER_NOT_FOUND");
  }
  return sanitizeUser(user);
}

module.exports = { signup, login, getCurrentUser, sanitizeUser };
