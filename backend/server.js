require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const db = require('./db');
const { authenticateUser, authorizeApi } = require('./middleware/auth.middleware');

const authRoutes = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const loomRoutes = require('./routes/loom.routes');
const groupRoutes = require('./routes/group.routes');
const powerRoutes = require('./routes/power.routes');
const hplantRoutes = require('./routes/hplant.routes');
const compressorRoutes = require('./routes/compressor.routes');
const analyticsRoutes = require('./routes/analytics.routes');
const weaverAnalyticsRoutes = require('./routes/weaver-analytics.routes');
const orderRoutes = require('./routes/order.routes');
const transactionRoutes = require('./routes/transaction.routes');
const reportRoutes = require('./routes/report.routes');
const settingsRoutes = require('./routes/settings.routes');
const whatsappRoutes = require('./routes/whatsapp.routes');

const app = express();

// Middleware - CORS configuration
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
  process.env.FRONTEND_URL
].filter(Boolean);

// Allow Codespaces domains dynamically
if (process.env.NODE_ENV === 'development') {
  allowedOrigins.push(/\.app\.github\.dev$/);
}

app.use(cors({
  origin: allowedOrigins,
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Connect the Prisma client to the existing PostgreSQL schema.
db.initSchema()
  .then(() => console.log('Prisma connected to PostgreSQL successfully'))
  .catch(err => console.error('PostgreSQL connection error:', err));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', database: 'postgresql', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
const protectedRoutes = [
  ['/api/dashboard', dashboardRoutes],
  ['/api/looms', loomRoutes],
  ['/api/groups', groupRoutes],
  ['/api/power', powerRoutes],
  ['/api/hplant', hplantRoutes],
  ['/api/compressors', compressorRoutes],
  ['/api/analytics', analyticsRoutes],
  ['/api/analytics', weaverAnalyticsRoutes],
  ['/api/orders', orderRoutes],
  ['/api/transactions', transactionRoutes],
  ['/api/reports', reportRoutes],
  ['/api/settings', settingsRoutes],
  ['/api/whatsapp', whatsappRoutes],
];
for (const [basePath, routes] of protectedRoutes) {
  app.use(basePath, authenticateUser, authorizeApi, routes);
}

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error'
  });
});

const PORT = process.env.PORT || 8001;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on port ${PORT}`);
});

module.exports = app;
