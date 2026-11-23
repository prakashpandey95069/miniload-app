import http from 'http';
import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import app from './src/app.js';
import pool from './src/config/db.js';
import dotenv from 'dotenv';

import { updateDriverLocation } from './src/models/userModel.js';

dotenv.config();

// --------------------------------------------------
// ENV VALIDATION
// --------------------------------------------------

if (!process.env.JWT_SECRET) {
  console.error(
    '❌ JWT_SECRET is missing in .env file. Server not starting.'
  );

  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  console.error(
    '❌ DATABASE_URL is missing in .env file. Server not starting.'
  );

  process.exit(1);
}

const PORT = process.env.PORT || 5000;

// --------------------------------------------------
// HTTP SERVER
// --------------------------------------------------

const httpServer = http.createServer(app);

// --------------------------------------------------
// SOCKET.IO
// --------------------------------------------------

const io = new Server(httpServer, {
  cors: {
    origin:
      process.env.CLIENT_URL ||
      'http://localhost:5173',

    methods: ['GET', 'POST'],
  },
});

// --------------------------------------------------
// SOCKET AUTHENTICATION
// --------------------------------------------------

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;

  // IMPORTANT:
  // Pehle tumhare code mein yahan tAoken typo tha.
  if (!token) {
    return next(
      new Error('Authentication token missing')
    );
  }

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET
    );

    // JWT payload:
    // { id, role }

    socket.user = decoded;

    next();
  } catch (error) {
    console.error(
      'Socket JWT Error:',
      error.message
    );

    next(
      new Error('Invalid or expired token')
    );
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
            customer_id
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

