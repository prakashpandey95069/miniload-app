import http from 'http';
import crypto from 'crypto';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import app from './src/app.js';
import pool from './src/config/db.js';
import { ensureSchemaMigrations } from './src/config/initSchema.js';
import dotenv from 'dotenv';

import { updateDriverLocation, findUserById } from './src/models/userModel.js';
import { parseCookies, SESSION_COOKIE_NAME } from './src/middlewares/authMiddleware.js';
import { markPickupArrivedNotified } from './src/models/bookingModel.js';
import { calculateDistanceKm } from './src/utils/vehicleMatching.js';
import { dispatchNotification } from './src/services/notificationService.js';

const PICKUP_ARRIVAL_RADIUS_KM = 0.3;

dotenv.config();

// --------------------------------------------------
// ENV VALIDATION
// --------------------------------------------------

if (!process.env.JWT_SECRET) {
  console.warn(
    '⚠️ JWT_SECRET is not set. Generating ephemeral in-memory signing key for this session.'
  );
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
}

if (!process.env.DATABASE_URL) {
  console.warn(
    '⚠️ DATABASE_URL is not set. Running with in-memory mock database.'
  );
}

const PORT = process.env.PORT || 3000;

// --------------------------------------------------
// HTTP SERVER
// --------------------------------------------------

const httpServer = http.createServer(app);

// --------------------------------------------------
// SOCKET.IO
// --------------------------------------------------

const io = new Server(httpServer, {
  transports: ['polling', 'websocket'],
  allowUpgrades: true,
  pingTimeout: 25000,
  pingInterval: 20000,
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (process.env.CLIENT_URL && origin === process.env.CLIENT_URL) {
        return callback(null, true);
      }
      try {
        const parsed = new URL(origin);
        if (
          parsed.hostname === 'localhost' ||
          parsed.hostname === '127.0.0.1' ||
          parsed.hostname.endsWith('.run.app') ||
          parsed.hostname.endsWith('.googleusercontent.com')
        ) {
          return callback(null, true);
        }
      } catch {
        // invalid origin
      }
      return callback(new Error('Origin not allowed by CORS'));
    },
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// --------------------------------------------------
// SOCKET AUTHENTICATION
// --------------------------------------------------

io.use(async (socket, next) => {
  const cookieToken = parseCookies(socket.handshake.headers?.cookie || '')[
    SESSION_COOKIE_NAME
  ];
  const token = socket.handshake.auth?.token || cookieToken;

  if (!token) {
    return next(new Error('Authentication token missing'));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const dbUser = await findUserById(decoded.id);
    if (!dbUser) {
      return next(new Error('Invalid or expired token'));
    }

    const currentVersion = Number(dbUser.token_version) || 1;
    const tokenVersion = Number(decoded.tv) || 1;
    if (tokenVersion !== currentVersion) {
      return next(new Error('Invalid or expired token'));
    }

    socket.user = {
      id: dbUser.id,
      role: dbUser.role,
      tv: currentVersion,
    };

    next();
  } catch (error) {
    console.error('Socket JWT Error:', error.message);
    next(new Error('Invalid or expired token'));
  }
});

// --------------------------------------------------
// SOCKET CONNECTION
// --------------------------------------------------

io.on('connection', (socket) => {
  const { id, role } = socket.user;

  console.log(
    `🔌 Socket connected: user=${id}, role=${role}`
  );

  // ------------------------------------------------
  // PERSONAL USER ROOM
  // ------------------------------------------------

  socket.join(`user-${id}`);

  // ------------------------------------------------
  // DRIVER ROOM
  // ------------------------------------------------

  if (role === 'driver') {
    socket.join('drivers');

    console.log(
      `🚚 Driver ${id} joined drivers room`
    );
  }

  // ------------------------------------------------
  // DRIVER LIVE LOCATION
  // ------------------------------------------------

  socket.on(
    'driver-location-update',
    async ({ latitude, longitude }) => {
      try {
        // Only drivers can send driver location
        if (role !== 'driver') {
          return;
        }

        // ------------------------------------------
        // VALIDATE LOCATION
        // ------------------------------------------

        const lat = Number(latitude);
        const lng = Number(longitude);

        if (
          !Number.isFinite(lat) ||
          !Number.isFinite(lng)
        ) {
          console.log(
            `⚠️ Invalid location from driver ${id}`
          );

          return;
        }

        // Valid latitude:
        // -90 to 90

        // Valid longitude:
        // -180 to 180

        if (
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          console.log(
            `⚠️ Location out of range from driver ${id}`
          );

          return;
        }

        // ------------------------------------------
        // SAVE DRIVER LOCATION
        // ------------------------------------------

        const driver =
          await updateDriverLocation(
            id,
            lat,
            lng
          );

        if (!driver) {
          console.log(
            `⚠️ Driver ${id} location was not updated`
          );

          return;
        }

        console.log(
          `📍 Driver ${id}: ${lat}, ${lng}`
        );

        // ------------------------------------------
        // FIND DRIVER'S ACTIVE BOOKING
        // ------------------------------------------

        const result = await pool.query(
          `
          SELECT
            id,
            customer_id,
            status,
            pickup_lat,
            pickup_lng,
            pickup_address,
            pickup_arrived_notified_at
          FROM bookings
          WHERE driver_id = $1
            AND status IN ('accepted', 'picked_up')
          ORDER BY created_at DESC
          LIMIT 1
          `,
          [id]
        );

        const booking = result.rows[0];

        // Driver currently has no active ride
        if (!booking) {
          return;
        }

        // ------------------------------------------
        // SEND LOCATION TO CUSTOMER
        // ------------------------------------------

        io
          .to(`user-${booking.customer_id}`)
          .emit(
            'driver-location-updated',
            {
              bookingId: booking.id,
              driverId: id,
              latitude: lat,
              longitude: lng,
            }
          );

        // ------------------------------------------
        // SERVER-AUTHORITATIVE PICKUP ARRIVAL CHECK (<= 300m, ONE-SHOT)
        // ------------------------------------------

        if (
          booking.status === 'accepted' &&
          !booking.pickup_arrived_notified_at &&
          booking.pickup_lat !== null &&
          booking.pickup_lng !== null
        ) {
          const pLat = Number(booking.pickup_lat);
          const pLng = Number(booking.pickup_lng);

          if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
            const distanceKm = calculateDistanceKm(lat, lng, pLat, pLng);

            if (distanceKm <= PICKUP_ARRIVAL_RADIUS_KM) {
              const flagged = await markPickupArrivedNotified(booking.id);
              if (flagged) {
                const approxMeters = Math.max(10, Math.round(distanceKm * 1000));
                io.to(`user-${booking.customer_id}`).emit('driver-arriving-pickup', {
                  bookingId: booking.id,
                  distanceMeters: approxMeters,
                });

                void dispatchNotification({
                  io,
                  userId: booking.customer_id,
                  bookingId: booking.id,
                  eventType: 'driver_arriving_pickup',
                  title: `Driver arriving near pickup — Booking #${booking.id}`,
                  body: `${driver.name || 'Your MiniLoad driver'} is within ~${approxMeters}m of pickup. Keep your pickup OTP ready.`,
                  targetUrl: `/tracking/${booking.id}`,
                });
              }
            }
          }
        }

      } catch (error) {
        console.error(
          '❌ Driver location update error:',
          error
        );
      }
    }
  );

  // ------------------------------------------------
  // DISCONNECT
  // ------------------------------------------------

  socket.on('disconnect', (reason) => {
    console.log(
      `🔌 Socket disconnected: user=${id}, reason=${reason}`
    );
  });
});

// --------------------------------------------------
// MAKE IO AVAILABLE TO EXPRESS CONTROLLERS
// --------------------------------------------------

app.set('io', io);

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

const server = httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
  ensureSchemaMigrations();
});




// const server = httpServer.listen(
//   PORT,
//   () => {
//     console.log(
//       `🚀 Server running on http://localhost:${PORT}`
//     );

//     console.log(
//       `🔌 Socket.IO ready`
//     );
//   }
// );

// --------------------------------------------------
// GRACEFUL SHUTDOWN
// --------------------------------------------------

const shutdown = async () => {
  console.log(
    '\n🛑 Shutting down server...'
  );

  try {
    await pool.end();

    server.close(() => {
      console.log(
        'Server process terminated.'
      );

      process.exit(0);
    });
  } catch (error) {
    console.error(
      'Shutdown error:',
      error
    );

    process.exit(1);
  }
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

