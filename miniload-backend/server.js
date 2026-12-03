import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import app from './src/app.js';
import pool from './src/config/db.js';
import { ensureSchemaMigrations } from './src/config/initSchema.js';
import dotenv from 'dotenv';

import { updateDriverLocation, findUserById } from './src/models/userModel.js';
import { parseCookies, SESSION_COOKIE_NAME } from './src/middlewares/authMiddleware.js';
import {
  markPickupArrivedNotified,
  getBookingAccessById,
} from './src/models/bookingModel.js';
import { calculateDistanceKm } from './src/utils/vehicleMatching.js';
import { dispatchNotification } from './src/services/notificationService.js';

const __serverFilename = fileURLToPath(import.meta.url);
const __serverDirname = path.dirname(__serverFilename);

const PICKUP_ARRIVAL_RADIUS_KM = 0.3;

// Bounded in-memory trip chat store per booking (max 30 messages/booking, 200 bookings)
const tripChatStore = new Map();

// Anti-bypass message sanitizer: blocks raw phone numbers & UPI IDs before Pickup OTP
const redactOffPlatformContact = (rawText) => {
  const original = String(rawText || '').trim().slice(0, 320);
  let text = original;
  let redacted = false;

  // Match Indian/international phone patterns including spaces, dashes, dots
  const phoneRegex = /(?:\+?\d[\s.\-()]*){7,14}/g;
  text = text.replace(phoneRegex, (match) => {
    const digitCount = match.replace(/\D/g, '').length;
    if (digitCount >= 7) {
      redacted = true;
      return '[Contact hidden until Pickup OTP]';
    }
    return match;
  });

  // Match common UPI IDs (e.g., name@ybl, 9876@okaxis, user@upi, paytm, ibl, axl)
  const upiRegex = /\b[a-zA-Z0-9._-]{2,}@(?:upi|ybl|ibl|axl|okhdfcbank|okaxis|okicici|oksbi|paytm|apl|fbl|waicici|wahdfcbank)\b/gi;
  if (upiRegex.test(text)) {
    redacted = true;
    text = text.replace(upiRegex, '[UPI hidden until Pickup OTP]');
  }

  return { text, redacted };
};

dotenv.config();

// --------------------------------------------------
// ENV VALIDATION & STABLE RUNTIME JWT SECRET
// --------------------------------------------------

if (!process.env.JWT_SECRET) {
  const secretFilePath = path.join(__serverDirname, '.runtime-jwt-secret');
  try {
    if (fs.existsSync(secretFilePath)) {
      const persisted = fs.readFileSync(secretFilePath, 'utf8').trim();
      if (persisted.length >= 32) {
        process.env.JWT_SECRET = persisted;
      }
    }
    if (!process.env.JWT_SECRET) {
      const generated = crypto.randomBytes(32).toString('hex');
      fs.writeFileSync(secretFilePath, generated, { mode: 0o600 });
      process.env.JWT_SECRET = generated;
      console.warn(
        '⚠️ JWT_SECRET is not set. Created persistent local signing key so sessions survive restarts.'
      );
    }
  } catch {
    process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  }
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
      name: dbUser.name || 'User',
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
  const { id, role, name } = socket.user;

  console.log(
    `🔌 Socket connected: user=${id}, role=${role}`
  );

  // ------------------------------------------------
  // PERSONAL USER ROOM
  // ------------------------------------------------

  socket.join(`user-${id}`);

  // ------------------------------------------------
  // ROLE ROOMS (DRIVERS & ADMINS)
  // ------------------------------------------------

  if (role === 'driver') {
    socket.join('drivers');

    console.log(
      `🚚 Driver ${id} joined drivers room`
    );
  }

  if (role === 'admin') {
    socket.join('admins');

    console.log(
      `🛡️ Admin ${id} joined admins live-tracking room`
    );
  }

  // ------------------------------------------------
  // ANTI-BYPASS SECURE IN-APP TRIP CHAT
  // ------------------------------------------------

  socket.on('trip-chat-join', async (payload, ack) => {
    try {
      const bookingId = Number(payload?.bookingId);
      if (!Number.isInteger(bookingId) || bookingId <= 0) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Invalid booking ID' });
        return;
      }

      const access = await getBookingAccessById(bookingId);
      if (!access) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Booking not found' });
        return;
      }

      const isAuthorized =
        role === 'admin' ||
        Number(access.customer_id) === Number(id) ||
        Number(access.driver_id) === Number(id);

      if (!isAuthorized) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Unauthorized for trip chat' });
        return;
      }

      socket.join(`trip-chat-${bookingId}`);
      const history = tripChatStore.get(bookingId) || [];
      const contactUnlocked =
        role === 'admin' ||
        access.status === 'picked_up' ||
        access.status === 'delivered';

      if (typeof ack === 'function') {
        ack({
          ok: true,
          bookingId,
          messages: history,
          contactUnlocked,
          status: access.status,
        });
      }
    } catch (error) {
      console.error('Trip chat join error:', error);
      if (typeof ack === 'function') ack({ ok: false, message: 'Unable to join trip chat' });
    }
  });

  socket.on('trip-chat-send', async (payload, ack) => {
    try {
      const bookingId = Number(payload?.bookingId);
      const rawMessage = String(payload?.text || '').trim();

      if (!Number.isInteger(bookingId) || bookingId <= 0 || !rawMessage) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Message cannot be empty' });
        return;
      }

      const access = await getBookingAccessById(bookingId);
      if (!access) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Booking not found' });
        return;
      }

      const isAuthorized =
        role === 'admin' ||
        Number(access.customer_id) === Number(id) ||
        Number(access.driver_id) === Number(id);

      if (!isAuthorized) {
        if (typeof ack === 'function') ack({ ok: false, message: 'Unauthorized to message on this trip' });
        return;
      }

      if (access.status === 'cancelled' || access.status === 'delivered') {
        if (typeof ack === 'function') {
          ack({ ok: false, message: 'Trip chat is closed for completed or cancelled bookings' });
        }
        return;
      }

      // Redact off-platform phone numbers & UPI IDs before Pickup OTP is verified
      const shouldGuardContact = role !== 'admin' && access.status !== 'picked_up';
      const sanitized = shouldGuardContact
        ? redactOffPlatformContact(rawMessage)
        : { text: rawMessage.slice(0, 320), redacted: false };

      const messageObj = {
        id: `${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        bookingId,
        senderId: id,
        senderRole: role,
        senderName: name || (role === 'driver' ? 'Driver' : role === 'admin' ? 'MiniLoad Support' : 'Customer'),
        text: sanitized.text,
        redacted: sanitized.redacted,
        createdAt: new Date().toISOString(),
      };

      const existing = tripChatStore.get(bookingId) || [];
      existing.push(messageObj);
      if (existing.length > 30) {
        existing.splice(0, existing.length - 30);
      }
      tripChatStore.set(bookingId, existing);
      if (tripChatStore.size > 200) {
        const oldestKey = tripChatStore.keys().next().value;
        tripChatStore.delete(oldestKey);
      }

      socket.join(`trip-chat-${bookingId}`);
      io.to(`trip-chat-${bookingId}`).emit('trip-chat-message', messageObj);

      if (typeof ack === 'function') {
        ack({ ok: true, message: messageObj, redacted: sanitized.redacted });
      }
    } catch (error) {
      console.error('Trip chat send error:', error);
      if (typeof ack === 'function') ack({ ok: false, message: 'Failed to send message' });
    }
  });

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
        // SEND LOCATION TO CUSTOMER & ADMINS
        // ------------------------------------------

        const locationPayload = {
          bookingId: booking.id,
          driverId: id,
          latitude: lat,
          longitude: lng,
        };

        io.to(`user-${booking.customer_id}`).emit(
          'driver-location-updated',
          locationPayload
        );
        io.to('admins').emit(
          'driver-location-updated',
          locationPayload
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
// SOCKET.IO /system TELEMETRY NAMESPACE (READ-ONLY + PING ACK)
// --------------------------------------------------

const systemNs = io.of('/system');
const seenEventIds = new Set();

const getSocketStats = () => {
  const mainSockets = [...io.sockets.sockets.values()];
  const sysSockets = [...systemNs.sockets.values()];
  const all = [...mainSockets, ...sysSockets];
  const transports = { websocket: 0, polling: 0 };

  for (const s of all) {
    const t = s.conn?.transport?.name;
    if (t === 'websocket') transports.websocket += 1;
    else transports.polling += 1;
  }

  const activeRooms = [];
  for (const [roomName, members] of io.sockets.adapter.rooms.entries()) {
    if (!io.sockets.sockets.has(roomName)) {
      activeRooms.push({ namespace: '/', room: roomName, members: members.size });
    }
  }
  for (const [roomName, members] of systemNs.adapter.rooms.entries()) {
    if (!systemNs.sockets.has(roomName)) {
      activeRooms.push({ namespace: '/system', room: roomName, members: members.size });
    }
  }

  return {
    mainNamespaceClients: mainSockets.length,
    systemNamespaceClients: sysSockets.length,
    totalClients: all.length,
    transports,
    activeRooms: activeRooms.slice(0, 15),
  };
};

systemNs.on('connection', (socket) => {
  socket.join('system-monitor');

  socket.emit('system:init', {
    socketId: socket.id,
    transport: socket.conn?.transport?.name || 'polling',
    stats: getSocketStats(),
    serverTime: new Date().toISOString(),
  });

  socket.conn?.on('upgrade', (transport) => {
    socket.emit('system:transport-upgraded', {
      transport: transport.name,
      at: new Date().toISOString(),
    });
  });

  // Real-time round-trip latency ping with server acknowledgment
  socket.on('system:ping', (payload, ack) => {
    const response = {
      serverTime: new Date().toISOString(),
      clientSentAt: Number(payload?.sentAt) || Date.now(),
      transport: socket.conn?.transport?.name || 'polling',
      stats: getSocketStats(),
    };
    if (typeof ack === 'function') {
      ack(response);
    }
  });

  // Idempotent room broadcast probe (prevents duplicate delivery on reconnect retries)
  socket.on('system:broadcast-probe', (payload, ack) => {
    const eventId = String(payload?.eventId || '').slice(0, 64);
    const label = String(payload?.label || 'Real-time dispatch sync').slice(0, 100);
    if (!eventId) {
      if (typeof ack === 'function') ack({ ok: false, reason: 'eventId required' });
      return;
    }

    if (seenEventIds.has(eventId)) {
      if (typeof ack === 'function') ack({ ok: true, deduplicated: true, eventId });
      return;
    }

    seenEventIds.add(eventId);
    if (seenEventIds.size > 500) {
      const first = seenEventIds.values().next().value;
      seenEventIds.delete(first);
    }

    const eventPayload = {
      type: 'socket_broadcast',
      eventId,
      summary: label,
      senderSocket: socket.id.slice(0, 8),
      transport: socket.conn?.transport?.name || 'polling',
      timestamp: new Date().toISOString(),
    };

    systemNs.to('system-monitor').emit('system:event', eventPayload);
    if (typeof ack === 'function') {
      ack({ ok: true, deduplicated: false, deliveredTo: systemNs.sockets.size, event: eventPayload });
    }
  });
});

// --------------------------------------------------
// MAKE IO & SOCKET STATS AVAILABLE TO EXPRESS CONTROLLERS
// --------------------------------------------------

app.set('io', io);
app.set('getSocketStats', getSocketStats);

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

const server = httpServer.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on port ${PORT}`);
  ensureSchemaMigrations();
});

// --------------------------------------------------
// GRACEFUL SHUTDOWN (KUBERNETES SIGTERM DRAINING)
// --------------------------------------------------

let shuttingDown = false;

const shutdown = async () => {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log('\n🛑 Shutting down server gracefully...');
  app.set('isShuttingDown', true);

  const forceTimer = setTimeout(() => {
    process.exit(0);
  }, 2000);
  forceTimer.unref();

  try {
    io.close();
    server.close(() => {
      console.log('Server process terminated.');
      process.exit(0);
    });
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await pool.end().catch(() => {});
  } catch (error) {
    console.error('Shutdown error:', error);
    process.exit(1);
  }
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);


