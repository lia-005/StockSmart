const mongoose = require('mongoose');
const config = require('./env');

async function connectDB() {
  await mongoose.connect(config.mongoUri);
  // Log the host only, never the full URI (it contains the password).
  console.log(`MongoDB connected: ${mongoose.connection.host}`);
}

module.exports = connectDB;
