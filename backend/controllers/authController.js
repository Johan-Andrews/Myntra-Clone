const authService = require("../services/authService");

async function signup(req, res, next) {
  try {
    const result = await authService.signup(req.body);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const user = await authService.getCurrentUser(req.user._id);
    return res.status(200).json({ user });
  } catch (err) {
    return next(err);
  }
}

module.exports = { signup, login, me };
