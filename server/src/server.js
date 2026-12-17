const config = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');

// Load every model so Mongoose knows about all indexes.
const User = require('./models/User');
const Product = require('./models/Product');
const Movement = require('./models/Movement');
const Invoice = require('./models/Invoice');
const InvoiceCounter = require('./models/InvoiceCounter');

async function start() {
  await connectDB();
  // Wait until unique/compound indexes exist before accepting requests.
  await Promise.all([
    User.init(),
    Product.init(),
    Movement.init(),
    Invoice.init(),
    InvoiceCounter.init(),
  ]);

  app.listen(config.port, () => {
    console.log(`StockSmart API running on http://localhost:${config.port}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
});
