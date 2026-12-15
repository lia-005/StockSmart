const jwt = require('jsonwebtoken');
const config = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Guards a route. Expects:  Authorization: Bearer <token>
// On success, req.user is the full user document (req.user.id is the id string).
const protect = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new AppError('Authentication required. Please log in.', 401);
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch (_err) {
    throw new AppError('Invalid or expired token. Please log in again.', 401);
  }

  // Look the user up every time so a deleted account stops working immediately.
  const user = await User.findById(payload.id);
  if (!user) {
    throw new AppError('Account no longer exists. Please log in again.', 401);
  }

  req.user = user;
  next();
});

module.exports = { protect };
