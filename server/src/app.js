const express = require('express');
const cors = require('cors');
const config = require('./config/env');
const authRoutes = require('./routes/authRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const productRoutes = require('./routes/productRoutes');
const movementRoutes = require('./routes/movementRoutes');

app.use('/api/products', movementRoutes);

const app = express();

app.use(cors({ origin: config.clientUrl }));
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ success: true, status: 'ok' });
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
// Phase 2+ will mount /api/products, /api/sales, /api/dashboard here.

app.use(notFound);
app.use(errorHandler);

module.exports = app;
