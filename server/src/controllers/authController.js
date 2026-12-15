const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const config = require('../config/env');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt ignores everything past 72 bytes

// Used so a login for an unknown email takes about as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// typeof check matters: it blocks tricks like {"email": {"$gt": ""}} (NoSQL injection).
const isText = (v) => typeof v === 'string' && v.trim().length > 0;

const signToken = (user) =>
  jwt.sign({ id: user.id, role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn,
  });

// POST /api/auth/register
const register = asyncHandler(async (req, res) => {
  // role is deliberately NOT read from the body: nobody can make themselves admin.
  const { name, shopName, email, password } = req.body || {};
  const errors = {};

  if (!isText(name)) errors.name = 'Name is required';
  if (!isText(shopName)) errors.shopName = 'Shop name is required';
  if (!isText(email)) errors.email = 'Email is required';
  else if (!EMAIL_RE.test(email.trim())) errors.email = 'Enter a valid email address';
  if (typeof password !== 'string' || password.length === 0) errors.password = 'Password is required';
  else if (password.length < PASSWORD_MIN) errors.password = `Password must be at least ${PASSWORD_MIN} characters`;
  else if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) errors.password = 'Password is too long';

  if (Object.keys(errors).length > 0) {
    throw new AppError('Validation failed', 400, errors);
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (await User.exists({ email: normalizedEmail })) {
    throw new AppError('Email is already registered', 400, { email: 'Email is already registered' });
  }

  // The password is hashed by the model's pre-save hook.
  const user = await User.create({
    name: name.trim(),
    shopName: shopName.trim(),
    email: normalizedEmail,
    password,
  });

  res.status(201).json({ success: true, token: signToken(user), user });
});

// POST /api/auth/login
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const errors = {};
  if (!isText(email)) errors.email = 'Email is required';
  if (typeof password !== 'string' || password.length === 0) errors.password = 'Password is required';
  if (Object.keys(errors).length > 0) {
    throw new AppError('Validation failed', 400, errors);
  }

  // password has select:false, so we ask for it explicitly here.
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+password');

  const passwordOk = user
    ? await user.comparePassword(password)
    : await bcrypt.compare(password, DUMMY_HASH).then(() => false);

  // Same message for "no such email" and "wrong password": don't reveal which emails exist.
  if (!user || !passwordOk) {
    throw new AppError('Invalid email or password', 401);
  }

  res.json({ success: true, token: signToken(user), user });
});

// GET /api/auth/me   (protected)
const me = asyncHandler(async (req, res) => {
  res.json({ success: true, user: req.user });
});

module.exports = { register, login, me };
