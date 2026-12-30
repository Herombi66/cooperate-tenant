if (process.env.NODE_ENV !== 'test') {
  require('dotenv').config();
}
const createError = require('http-errors');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');
const helmet = require('helmet');
const cors = require('cors');

const indexRouter = require('./routes/index');
const usersRouter = require('./routes/users');
const dashboardRouter = require('./routes/dashboard');
const contributionsRouter = require('./routes/contributions');
const expensesRouter = require('./routes/expenses');
const layyahRouter = require('./routes/layyah');
const applicationsRouter = require('./routes/applications');
const cooperativeFundRouter = require('./routes/cooperativeFund');
const authRouter = require('./routes/auth');
const membersRouter = require('./routes/members');
// notifications router migrated to src/modules
const loanRepaymentsRouter = require('./src/modules/loans/loan-repayments.routes');
const settingsRouter = require('./routes/settings');
const profitSharesRouter = require('./routes/profitShares');
const reportsRouter = require('./routes/reports');
const communicationRouter = require('./routes/communication');
const directMessagesRouter = require('./routes/directMessages');
const treasurerRouter = require('./routes/treasurer');
const withdrawalsRouter = require('./routes/withdrawals');
const complaintsRouter = require('./routes/complaints');
const bulkUploadsRouter = require('./routes/bulkUploads');
const auditRouter = require('./routes/audit');
const securityRouter = require('./routes/security');
const receiptTemplatesRouter = require('./routes/receiptTemplates');
const documentTemplatesRouter = require('./routes/documentTemplates');

// Import new middleware
const tenantContext = require('./src/middleware/tenant-context');

// Initialize database
const { testConnection, sequelize } = require('./db/connection');
const runMigrations = require('./run_all_migrations');
const repairDatabase = require('./db/repair');

if (process.env.NODE_ENV !== 'test') {
  testConnection();
}
require('./models');

// Run migrations, repairs, and seed initial accounts on startup
if (process.env.NODE_ENV !== 'test' && !process.env.SKIP_DB_INIT) {
  const seedDefaults = require('./db/seedDefaults');
  repairDatabase()
    .then(async () => {
      console.log('✅ Startup DB Repair completed.');
      try {
        await sequelize.sync();
        console.log('✅ All database tables synchronized successfully.');
      } catch (sErr) {
        console.warn('⚠️ Sequelize sync notice:', sErr.message);
      }
      await seedDefaults();
    })
    .catch(err => console.error('❌ Startup DB Repair / Init failed:', err));
}

const app = express();

// Avoid 304 responses with empty bodies for API clients (fixes Layyah groups list/search issues on some deployments)
app.set('etag', false);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginEmbedderPolicy: false
}));

// -----------------------------
// CORS CONFIGURATION
// -----------------------------
// Parse FRONTEND_URL from env (comma separated)
const envOrigins = [
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',') : []),
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(',') : [])
].map(url => url.trim()).filter(Boolean);

const allowedOrigins = Array.from(new Set([
  ...envOrigins,
  "http://localhost:5173",            // Local frontend (Vite default)
  "http://localhost:5174",            // Local frontend (Vite alternative)
  "http://localhost:3000",            // Local frontend (alt)
  "http://127.0.0.1:3000",            // Local frontend (alt)
  "https://imanmcs-project.vercel.app", // Default Vercel domain
  "https://imanmcs.vercel.app",        // Alternative Vercel domain
  "https://imanmcs.duckdns.org",       // Dynamic DNS domain
  "https://www.imanmcs.com",           // Custom domain
  "https://imanmcs.com",               // Custom domain (root)
  "https://app.imanmcs.com",           // Member portal
  "https://admin.imanmcs.com",         // Admin portal
  "http://imanmcs.duckdns.org",        // Digital Ocean domain (HTTP)
  "https://cooperative.nappsgombe.org",     // NAPPS MCS Gombe custom domain
  "http://cooperative.nappsgombe.org",      // NAPPS MCS Gombe custom domain (HTTP)
  "https://www.cooperative.nappsgombe.org", // NAPPS MCS Gombe custom domain (www)
  "http://www.cooperative.nappsgombe.org",  // NAPPS MCS Gombe custom domain (www HTTP)
  "http://209.38.106.28:3000"          // Direct IP frontend (production/staging)
]));

const isAllowedOrigin = (origin) => {
  // Allow all origins in non-production environments to easily test custom domains
  if (process.env.NODE_ENV !== 'production') return true;

  if (!origin) return true;
  if (allowedOrigins.includes(origin)) return true;
  try {
    const { hostname } = new URL(origin);
    const lowerHost = hostname.toLowerCase();
    if (lowerHost === 'localhost' || lowerHost === '127.0.0.1') return true;
    if (lowerHost === '209.38.106.28') return true;
    if (lowerHost === 'imanmcs.com' || lowerHost === 'www.imanmcs.com') return true;
    if (lowerHost.endsWith('.imanmcs.com')) return true;
    if (lowerHost === 'fmcksmcs.com' || lowerHost === 'www.fmcksmcs.com') return true;
    if (lowerHost.endsWith('.fmcksmcs.com') || lowerHost.includes('fmcksmcs')) return true;
    if (lowerHost === 'cooperative.nappsgombe.org' || lowerHost === 'www.cooperative.nappsgombe.org') return true;
    if (lowerHost === 'nappsgombe.org' || lowerHost.endsWith('.nappsgombe.org')) return true;
    if (lowerHost.endsWith('.duckdns.org') && lowerHost.includes('imanmcs')) return true;
    if (lowerHost.endsWith('.vercel.app')) return true;
    return false; // Reject unknown origins in production
  } catch {
    return false;
  }
};

// Add unique debug route to identify server version
app.get('/debug-check', (req, res) => {
  res.json({ 
    message: 'Backend is running correctly', 
    timestamp: new Date().toISOString()
  });
});

// Manual trigger for DB repair (restricted to non-production or authenticated maintenance)
app.get('/debug-repair', async (req, res) => {
  const isDev = process.env.NODE_ENV !== 'production';
  const hasMaintenanceKey = process.env.MAINTENANCE_KEY && req.headers['x-maintenance-key'] === process.env.MAINTENANCE_KEY;
  if (!isDev && !hasMaintenanceKey) {
    return res.status(403).json({ success: false, message: 'Forbidden: Maintenance route disabled in production' });
  }

  try {
    const result = await repairDatabase();
    res.json({
      message: 'Database repair script executed manually',
      timestamp: new Date().toISOString(),
      result
    });
  } catch (err) {
    res.status(500).json({ 
      message: 'Error executing repair script',
      error: err.message 
    });
  }
});

const corsOptions = {
  origin: function(origin, callback) {
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    } else {
      console.log('❌ CORS Blocked Origin:', origin);
      const err = new Error(`Not allowed by CORS: ${origin}`);
      err.status = 403;
      return callback(err);
    }
  },
  credentials: true,
  methods: ['GET','POST','PUT','DELETE','PATCH','OPTIONS'],
  exposedHeaders: ['ETag'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-CSRF-Token',
    'X-XSRF-Token',
    'X-Requested-With',
    'If-Match',
    'If-None-Match',
    'x-tenant-id',
    'X-Tenant-Id'
  ]
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions)); // Enable pre-flight for all routes

// Health check (supports /health, /api/health)
const healthCheckHandler = (req, res) => {
  res.json({
    status: 'OK',
    message: 'Care & Support (C&S) Backend is running',
    timestamp: new Date().toISOString()
  });
};
app.get('/health', healthCheckHandler);
app.get('/api/health', healthCheckHandler);

// View engine setup
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'jade');

app.use(logger('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: false, limit: '10mb' }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));

// Disable caching for API routes to prevent stale/empty conditional responses
app.use((req, res, next) => {
  if (req.path.startsWith('/uploads')) return next();
  res.setHeader('Cache-Control', 'no-store');
  return next();
});

// Tenant context middleware - adds tenantId and tenantSettings to request
app.use(tenantContext);

// Serve uploaded files with proper CORS headers
app.use('/uploads', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

  if (req.method === 'OPTIONS') return res.sendStatus(200);

  express.static(path.join(__dirname, 'uploads'))(req, res, next);
});

// -----------------------------
// API ROUTES
// -----------------------------
const apiRouter = express.Router();
apiRouter.use('/uploads', (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  express.static(path.join(__dirname, 'uploads'))(req, res, next);
});
apiRouter.get('/health', healthCheckHandler);
const { requireModule } = require('./middleware/module-check');
apiRouter.use('/', indexRouter);
apiRouter.use('/users', usersRouter);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/contributions', contributionsRouter);
apiRouter.use('/expenses', requireModule('expenses'), expensesRouter);
apiRouter.use('/layyah', requireModule('layyah'), layyahRouter);
apiRouter.use('/applications', applicationsRouter);
apiRouter.use('/cooperative-fund', cooperativeFundRouter);
apiRouter.use('/auth', authRouter);
apiRouter.use('/members', membersRouter);
const apiModulesRouter = require('./src/modules');
apiRouter.use('/', apiModulesRouter);
apiRouter.use('/loan-repayments', loanRepaymentsRouter);
apiRouter.use('/settings', settingsRouter);
apiRouter.use('/profit-shares', requireModule('profit_sharing'), profitSharesRouter);
apiRouter.use('/reports', reportsRouter);
apiRouter.use('/communication', communicationRouter);
apiRouter.use('/direct-messages', directMessagesRouter);
apiRouter.use('/treasurer', treasurerRouter);
apiRouter.use('/withdrawals', withdrawalsRouter);
apiRouter.use('/complaints', complaintsRouter);
apiRouter.use('/bulk-uploads', bulkUploadsRouter);
apiRouter.use('/audit', auditRouter);
apiRouter.use('/security', securityRouter);
apiRouter.use('/receipt-templates', requireModule('receipt_designer'), receiptTemplatesRouter);
apiRouter.use('/receipts', requireModule('receipt_designer'), receiptTemplatesRouter);
apiRouter.use('/document-templates', requireModule('document_designer'), documentTemplatesRouter);
apiRouter.use('/documents', requireModule('document_designer'), documentTemplatesRouter);
const aiRouter = require('./src/modules/ai/routes/ai.routes');
apiRouter.use('/ai', aiRouter);

// Support both /api/* and root /* paths
app.use('/api', apiRouter);
app.use('/', apiRouter);

// 404 handler
app.use(function(req, res, next) {
  next(createError(404));
});

// Error handler
app.use(function(err, req, res, next) {
  const isCorsBlocked = err?.status === 403 && /Not allowed by CORS/i.test(err?.message || '');

  if (err.status !== 404 && !isCorsBlocked) {
    console.error('Error:', err);
  }
  if (isCorsBlocked) {
    console.warn('❌ CORS Blocked:', err.message);
  }

  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error',
    error: req.app.get('env') === 'development' ? err.stack : undefined
  });
});

// -----------------------------
// START SERVER
// -----------------------------
if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`✅ Backend running on port ${PORT}`);
  });
}

module.exports = app;
