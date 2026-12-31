import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import authRoutes from './routes/authRoutes.js';
import bookingRoutes from './routes/bookingRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import ratingRoutes from './routes/ratingRoutes.js';
import kycRoutes from './routes/kycRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import referralRoutes from './routes/referralRoutes.js';
import routeRoutes from './routes/routeRoutes.js';
import locationRoutes from './routes/locationRoutes.js';
import addressRoutes from './routes/addressRoutes.js';
import graphqlRoutes from './routes/graphqlRoutes.js';
import systemRoutes from './routes/systemRoutes.js';
import ticketRoutes from './routes/ticketRoutes.js';
import returnLoadRoutes from './routes/returnLoadRoutes.js';
import { handleRazorpayWebhook } from './controllers/paymentController.js';
import {
  createRateLimiter,
  securityHeaders,
} from './middlewares/securityMiddleware.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const frontendDistPath = path.resolve(__dirname, '../../miniload-frontend/dist');

const app = express();
app.set('trust proxy', 1);
app.set('isShuttingDown', false);

// Security headers
app.use(securityHeaders);

// Restrict CORS on API routes instead of wildcard *
const corsOptionsDelegate = (req, callback) => {
  const origin = req.header('Origin');
  if (!origin) {
    return callback(null, { origin: false });
  }

  const host = req.header('X-Forwarded-Host') || req.header('Host');
  try {
    const parsedOrigin = new URL(origin);
    const isSameHost = Boolean(host && parsedOrigin.host === host);
    const isConfiguredClient = Boolean(
      process.env.CLIENT_URL && origin === process.env.CLIENT_URL
    );

    if (isSameHost || isConfiguredClient) {
      return callback(null, { origin: true, credentials: true });
    }
  } catch {
    // Reject malformed origins
  }

  return callback(null, { origin: false });
};

app.use(cors(corsOptionsDelegate));

// Rate limiter (Sliding-Window Counter)

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 1200,
  keyPrefix: 'api',
  message: 'Too many requests. Please slow down and try again shortly.',
});

// Razorpay webhook MUST read raw unmodified body bytes for HMAC-SHA256 verification
app.post(
  '/api/payments/webhook/razorpay',
  express.raw({ type: 'application/json', limit: '256kb' }),
  handleRazorpayWebhook
);

// KYC upload route uses a dedicated 3MB JSON parser for compressed document photos
app.use('/api/kyc', apiLimiter, express.json({ limit: '3mb' }), kycRoutes);

// All other routes remain strictly capped at 100kb
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

// Health & Kubernetes Liveness/Readiness Probes
app.get('/api/health', (req, res) => {
  res.json({
    status: app.get('isShuttingDown') ? 'draining' : 'ok',
    message: 'MiniLoad API Running',
    uptimeSec: Math.floor(process.uptime()),
    integrations: {
      database: Boolean(process.env.SQL_HOST && process.env.SQL_DB_NAME),
      razorpay: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      razorpayWebhook: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
      resendEmail: Boolean(process.env.RESEND_API_KEY),
      webPush: Boolean(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY),
      googleMaps: Boolean(process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY),
      adminRegistration: Boolean((process.env.ADMIN_REGISTER_SECRET || '').trim().length >= 16),
    },
  });
});

app.get('/api/health/live', (req, res) => {
  res.status(200).json({ status: 'alive', pid: process.pid });
});

app.get('/api/health/ready', (req, res) => {
  if (app.get('isShuttingDown')) {
    return res.status(503).json({ status: 'not_ready', reason: 'Graceful shutdown draining' });
  }
  return res.status(200).json({ status: 'ready', uptimeSec: Math.floor(process.uptime()) });
});

app.use('/api/auth', authRoutes);
app.use('/api/bookings', apiLimiter, bookingRoutes);
app.use('/api/admin', apiLimiter, adminRoutes);
app.use('/api/ratings', apiLimiter, ratingRoutes);
app.use('/api/payments', apiLimiter, paymentRoutes);
app.use('/api/notifications', apiLimiter, notificationRoutes);
app.use('/api/referrals', apiLimiter, referralRoutes);
app.use('/api/routes', apiLimiter, routeRoutes);
app.use('/api/locations', locationRoutes);
app.use('/api/addresses', apiLimiter, addressRoutes);
app.use('/api/graphql', apiLimiter, graphqlRoutes);
app.use('/api/system', systemRoutes);
app.use('/api/tickets', apiLimiter, ticketRoutes);
app.use('/api/return-loads', apiLimiter, returnLoadRoutes);

// Serve built frontend static assets and SPA fallback
if (fs.existsSync(frontendDistPath)) {
  app.use(
    express.static(frontendDistPath, {
      setHeaders: (res, filePath) => {
        if (
          filePath.endsWith('index.html') ||
          filePath.endsWith('sw.js') ||
          filePath.endsWith('push-sw.js') ||
          filePath.endsWith('version.json') ||
          filePath.endsWith('manifest.webmanifest')
        ) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
        if (filePath.endsWith('.webmanifest')) {
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
        }
      },
    })
  );

  app.use((req, res, next) => {
    if (
      (req.method === 'GET' || req.method === 'HEAD') &&
      !req.path.startsWith('/api') &&
      !req.path.startsWith('/socket.io')
    ) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.sendFile(path.join(frontendDistPath, 'index.html'));
    }
    next();
  });
} else {
  app.get('/', (req, res) => {
    res.send('MiniLoad API Running');
  });
}

export default app;