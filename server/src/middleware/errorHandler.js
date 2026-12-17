const config = require('../config/env');

// Unknown route -> 404 JSON (instead of Express's default HTML page).
function notFound(req, res) {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// One place that turns any error into a clean JSON response.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.statusCode || 500;
  let message = err.message || 'Something went wrong';
  let errors = err.fieldErrors || undefined;

  // Mongoose schema validation failed (e.g. missing required field)
  if (err.name === 'ValidationError') {
    status = 400;
    message = 'Validation failed';
    errors = {};
    Object.entries(err.errors).forEach(([path, e]) => {
      errors[path] = e.message;
    });
  }
  // Bad ObjectId etc.
  else if (err.name === 'CastError') {
    status = 400;
    message = `Invalid value for ${err.path}`;
  }
  // Duplicate key (unique index), e.g. same email registered twice at the same instant
  else if (err.code === 11000) {
    status = 400;
    const keyPattern = err.keyPattern || {};
    const field = Object.keys(keyPattern)[0];
    if (field === 'email') {
      message = 'Email is already registered';
      errors = { email: message };
    } else if (keyPattern.sku || keyPattern.owner) {
      message = 'You already have a product with this SKU';
      errors = { sku: message };
    } else {
      message = 'Duplicate value';
      if (field) errors = { [field]: message };
    }
  }
  // Token problems
  else if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
    status = 401;
    message = 'Invalid or expired token. Please log in again.';
  }
  // Malformed JSON body
  else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON';
  }

  if (status >= 500) {
    console.error(err);
    if (config.nodeEnv === 'production') message = 'Internal server error';
  }

  res.status(status).json({ success: false, message, ...(errors && { errors }) });
}

module.exports = { notFound, errorHandler };
