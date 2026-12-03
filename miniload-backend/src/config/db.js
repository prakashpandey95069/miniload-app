import { Pool } from '@neondatabase/serverless';
import dotenv from 'dotenv';

dotenv.config();

const createMockPool = () => {
  console.warn('[AI Studio] DATABASE_URL not set — using in-memory mock database');

  const users = [];
  const bookings = [];
  const ratings = [];
  const kycDocs = [];
  const pushSubscriptions = [];
  const notifications = [];
  const notificationPreferences = new Map();
  const referrals = [];
  const driverPayouts = [];
  const passwordResetTokens = [];
  const userRecoveryCodes = [];
  const savedAddresses = [];
  const sosAlerts = [];
  const driverShiftGoals = new Map();
  let nextUserId = 1;
  let nextBookingId = 1;
  let nextRatingId = 1;
  let nextKycId = 1;
  let nextPushSubId = 1;
  let nextNotificationId = 1;
  let nextReferralId = 1;
  let nextPayoutId = 1;
  let nextResetTokenId = 1;
  let nextRecoveryCodeId = 1;
  let nextSavedAddressId = 1;
  let nextSosAlertId = 1;

  const haversineKm = (lat1, lon1, lat2, lon2) => {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  return {
    on: () => {},
    end: async () => {},
    connect: async () => ({
      query: async (text, params) => mockQuery(text, params),
      release: () => {},
    }),
    query: async (text, params = []) => mockQuery(text, params),
  };

  async function mockQuery(rawSql, params = []) {
    const sql = rawSql.replace(/\s+/g, ' ').trim();

    // --- USERS ---
    if (sql.startsWith('INSERT INTO users')) {
      const [name, email, password, role, phone, isVerified] = params;
      const user = {
        id: nextUserId++,
        name,
        email,
        password,
        role,
        phone: phone || null,
        is_verified: Boolean(isVerified),
        verification_status: isVerified ? 'approved' : 'pending',
        latitude: null,
        longitude: null,
        location_updated_at: null,
        referral_code: null,
        referred_by_user_id: null,
        referral_credits: 0,
        token_version: 1,
        created_at: new Date().toISOString(),
      };
      users.push(user);
      return {
        rows: [
          {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            phone: user.phone,
            is_verified: user.is_verified,
            created_at: user.created_at,
          },
        ],
      };
    }

    if (
      sql.includes('FROM users WHERE email = $1') ||
      sql.includes('FROM users WHERE LOWER(email) = LOWER($1)')
    ) {
      const target = String(params[0] || '').trim().toLowerCase();
      const user = users.find((u) => String(u.email || '').toLowerCase() === target);
      return { rows: user ? [{ ...user }] : [] };
    }

    if (sql.includes("REGEXP_REPLACE(COALESCE(phone, '')")) {
      const cleanDigits = String(params[0] || '').replace(/\D/g, '');
      const lastTen = String(params[1] || cleanDigits.slice(-10)).replace(/\D/g, '');
      const user = users.find((u) => {
        const storedDigits = String(u.phone || '').replace(/\D/g, '');
        if (!storedDigits) return false;
        return storedDigits === cleanDigits || storedDigits.slice(-10) === lastTen;
      });
      return { rows: user ? [{ ...user }] : [] };
    }

    if (
      sql.startsWith('UPDATE users SET password = $1') &&
      sql.includes('WHERE id = $2')
    ) {
      const [hashedPassword, id] = params;
      const user = users.find((u) => u.id === Number(id));
      if (!user) return { rows: [] };
      user.password = hashedPassword;
      user.token_version = (Number(user.token_version) || 1) + 1;
      return {
        rows: [
          {
            id: user.id,
            email: user.email,
            token_version: user.token_version,
          },
        ],
      };
    }

    if (sql.startsWith('UPDATE users SET token_version = COALESCE(token_version, 1) + 1 WHERE id = $1')) {
      const id = Number(params[0]);
      const user = users.find((u) => u.id === id);
      if (!user) return { rows: [] };
      user.token_version = (Number(user.token_version) || 1) + 1;
      return { rows: [{ id: user.id, token_version: user.token_version }] };
    }

    if (sql.includes('password, role, phone, is_verified') && sql.includes('FROM users WHERE id = $1')) {
      const id = Number(params[0]);
      const user = users.find((u) => u.id === id);
      return {
        rows: user
          ? [{ ...user, token_version: Number(user.token_version) || 1 }]
          : [],
      };
    }

    if (sql.includes('FROM users WHERE id = $1')) {
      const id = Number(params[0]);
      const user = users.find((u) => u.id === id);
      return {
        rows: user
          ? [
              {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                phone: user.phone,
                is_verified: user.is_verified,
                verification_status: user.verification_status,
                latitude: user.latitude,
                longitude: user.longitude,
                referral_code: user.referral_code || null,
                referred_by_user_id: user.referred_by_user_id || null,
                referral_credits: Number(user.referral_credits) || 0,
                token_version: Number(user.token_version) || 1,
                created_at: user.created_at,
              },
            ]
          : [],
      };
    }

    if (sql.startsWith('INSERT INTO driver_kyc_documents')) {
      const [
        driverId,
        license_number,
        vehicle_type,
        vehicle_number,
        id_proof_type,
        id_proof_number,
        license_image_data,
        rc_image_data,
      ] = params;
      const existing = kycDocs.find((k) => k.driver_id === Number(driverId));
      const now = new Date().toISOString();
      if (existing) {
        existing.license_number = license_number;
        existing.vehicle_type = vehicle_type;
        existing.vehicle_number = vehicle_number;
        existing.id_proof_type = id_proof_type;
        existing.id_proof_number = id_proof_number;
        if (license_image_data) existing.license_image_data = license_image_data;
        if (rc_image_data) existing.rc_image_data = rc_image_data;
        existing.review_notes = null;
        existing.updated_at = now;
        return { rows: [{ ...existing }] };
      }
      const doc = {
        id: nextKycId++,
        driver_id: Number(driverId),
        license_number,
        vehicle_type,
        vehicle_number,
        id_proof_type,
        id_proof_number,
        license_image_data: license_image_data || null,
        rc_image_data: rc_image_data || null,
        review_notes: null,
        submitted_at: now,
        updated_at: now,
      };
      kycDocs.push(doc);
      return { rows: [{ ...doc }] };
    }

    if (sql.includes('UPDATE driver_kyc_documents SET review_notes = $1')) {
      const [reviewNotes, driverId] = params;
      const doc = kycDocs.find((k) => k.driver_id === Number(driverId));
      if (doc) {
        doc.review_notes = reviewNotes || null;
        doc.updated_at = new Date().toISOString();
      }
      return { rows: [] };
    }

    if (sql.includes("SET verification_status = 'pending', is_verified = false")) {
      const id = Number(params[0]);
      const user = users.find((u) => u.id === id && u.role === 'driver');
      if (user) {
        user.verification_status = 'pending';
        user.is_verified = false;
      }
      return { rows: [] };
    }

    if (sql.includes('FROM users u LEFT JOIN driver_kyc_documents k') && sql.includes('WHERE u.id = $1')) {
      const id = Number(params[0]);
      const user = users.find((u) => u.id === id && u.role === 'driver');
      if (!user) return { rows: [] };
      const k = kycDocs.find((doc) => doc.driver_id === user.id);
      return {
        rows: [
          {
            driver_id: user.id,
            name: user.name,
            email: user.email,
            phone: user.phone,
            is_verified: user.is_verified,
            verification_status: user.verification_status,
            license_number: k?.license_number || null,
            vehicle_type: k?.vehicle_type || null,
            vehicle_number: k?.vehicle_number || null,
            id_proof_type: k?.id_proof_type || null,
            id_proof_number: k?.id_proof_number || null,
            license_image_data: k?.license_image_data || null,
            rc_image_data: k?.rc_image_data || null,
            review_notes: k?.review_notes || null,
            submitted_at: k?.submitted_at || null,
            updated_at: k?.updated_at || null,
          },
        ],
      };
    }

    if (sql.startsWith('UPDATE users SET latitude = $1')) {
      const [lat, lng, driverId] = params;
      const user = users.find(
        (u) => u.id === Number(driverId) && u.role === 'driver' && u.is_verified
      );
      if (!user) return { rows: [] };
      user.latitude = Number(lat);
      user.longitude = Number(lng);
      user.location_updated_at = new Date().toISOString();
      return {
        rows: [
          {
            id: user.id,
            name: user.name,
            latitude: user.latitude,
            longitude: user.longitude,
            location_updated_at: user.location_updated_at,
          },
        ],
      };
    }

    if (
      sql.includes("verification_status = 'pending'") &&
      sql.includes("role = 'driver'")
    ) {
      const pending = users
        .filter((u) => u.role === 'driver' && u.verification_status === 'pending')
        .map(({ id, name, email, phone, created_at }) => {
          const k = kycDocs.find((doc) => doc.driver_id === id);
          return {
            id,
            name,
            email,
            phone,
            created_at,
            license_number: k?.license_number || null,
            vehicle_type: k?.vehicle_type || null,
            vehicle_number: k?.vehicle_number || null,
            id_proof_type: k?.id_proof_type || null,
            id_proof_number: k?.id_proof_number || null,
            license_image_data: k?.license_image_data || null,
            rc_image_data: k?.rc_image_data || null,
            kyc_submitted_at: k?.submitted_at || null,
          };
        });
      return { rows: pending };
    }

    if (sql.includes("SET is_verified = true, verification_status = 'approved'")) {
      const id = Number(params[0]);
      const user = users.find((u) => u.id === id && u.role === 'driver');
      if (!user) return { rows: [] };
      user.is_verified = true;
      user.verification_status = 'approved';
      return { rows: [{ id: user.id, name: user.name, email: user.email }] };
    }

    if (sql.includes("SET is_verified = false, verification_status = 'rejected'")) {
      const id = Number(params[0]);
      const user = users.find((u) => u.id === id && u.role === 'driver');
      if (!user) return { rows: [] };
      user.is_verified = false;
      user.verification_status = 'rejected';
      return { rows: [{ id: user.id, name: user.name, email: user.email }] };
    }

    if (sql.includes('AS distance_km FROM users')) {
      const [pickupLat, pickupLng, limit] = params;
      const nearby = users
        .filter(
          (u) =>
            u.role === 'driver' &&
            u.is_verified &&
            u.verification_status === 'approved' &&
            u.latitude !== null &&
            u.longitude !== null
        )
        .map((u) => ({
          id: u.id,
          name: u.name,
          phone: u.phone,
          latitude: u.latitude,
          longitude: u.longitude,
          distance_km: haversineKm(Number(pickupLat), Number(pickupLng), u.latitude, u.longitude),
        }))
        .sort((a, b) => a.distance_km - b.distance_km)
        .slice(0, Number(limit) || 5);
      return { rows: nearby };
    }

    // --- DRIVER PAYOUTS ---
    if (
      sql.includes('FROM users u LEFT JOIN driver_kyc_documents k ON k.driver_id = u.id') &&
      sql.includes("WHERE u.role = 'driver' ORDER BY u.name ASC")
    ) {
      const rows = users
        .filter((u) => u.role === 'driver')
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')))
        .map((u) => {
          const k = kycDocs.find((doc) => doc.driver_id === u.id);
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            is_verified: u.is_verified,
            verification_status: u.verification_status,
            created_at: u.created_at,
            vehicle_type: k?.vehicle_type || null,
            vehicle_number: k?.vehicle_number || null,
          };
        });
      return { rows };
    }

    if (sql.includes("WHERE b.status = 'delivered' AND b.driver_id IS NOT NULL")) {
      const rows = bookings
        .filter((b) => b.status === 'delivered' && b.driver_id !== null && b.driver_id !== undefined)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((b) => {
          const customer = users.find((u) => u.id === b.customer_id);
          return {
            id: b.id,
            driver_id: b.driver_id,
            estimated_fare: b.estimated_fare,
            payment_status: b.payment_status,
            payment_method: b.payment_method,
            vehicle_type: b.vehicle_type,
            pickup_address: b.pickup_address,
            drop_address: b.drop_address,
            payout_id: b.payout_id ?? null,
            created_at: b.created_at,
            customer_name: customer ? customer.name : 'Customer',
          };
        });
      return { rows };
    }

    if (sql.includes('FROM driver_payouts p JOIN users d')) {
      const rows = [...driverPayouts]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((p) => {
          const driver = users.find((u) => u.id === p.driver_id);
          const k = kycDocs.find((doc) => doc.driver_id === p.driver_id);
          const admin = users.find((u) => u.id === p.processed_by_admin_id);
          return {
            ...p,
            driver_name: driver ? driver.name : 'Driver Partner',
            driver_phone: driver ? driver.phone : null,
            driver_email: driver ? driver.email : null,
            driver_vehicle_number: k?.vehicle_number || null,
            processed_by_name: admin ? admin.name : 'Admin',
          };
        });
      return { rows };
    }

    if (
      sql.includes("FROM bookings WHERE driver_id = $1 AND status = 'delivered' AND payout_id IS NULL")
    ) {
      const driverId = Number(params[0]);
      const rows = bookings
        .filter(
          (b) =>
            b.driver_id === driverId &&
            b.status === 'delivered' &&
            (b.payout_id === null || b.payout_id === undefined)
        )
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        .map((b) => ({ id: b.id, estimated_fare: b.estimated_fare }));
      return { rows };
    }

    if (sql.startsWith('INSERT INTO driver_payouts')) {
      const [
        driver_id,
        processed_by_admin_id,
        trip_count,
        gross_fare,
        platform_fee,
        driver_gross_earnings,
        tax_deduction,
        net_amount,
        payout_method,
        utr_reference,
        status,
        notes,
      ] = params;
      const now = new Date().toISOString();
      const record = {
        id: nextPayoutId++,
        driver_id: Number(driver_id),
        processed_by_admin_id: processed_by_admin_id ? Number(processed_by_admin_id) : null,
        trip_count: Number(trip_count) || 0,
        gross_fare: Number(gross_fare) || 0,
        platform_fee: Number(platform_fee) || 0,
        driver_gross_earnings: Number(driver_gross_earnings) || 0,
        tax_deduction: Number(tax_deduction) || 0,
        net_amount: Number(net_amount) || 0,
        payout_method: payout_method || 'bank_transfer',
        utr_reference: utr_reference || null,
        status: status || 'paid',
        notes: notes || null,
        settled_at: status === 'paid' ? now : null,
        created_at: now,
        updated_at: now,
      };
      driverPayouts.push(record);
      return { rows: [{ ...record }] };
    }

    if (sql.startsWith('UPDATE bookings SET payout_id = $1 WHERE id = ANY($2::int[])')) {
      const [payoutId, bookingIds, driverId] = params;
      const idSet = new Set((bookingIds || []).map((v) => Number(v)));
      const updatedIds = [];
      for (const b of bookings) {
        if (
          idSet.has(b.id) &&
          b.driver_id === Number(driverId) &&
          b.status === 'delivered' &&
          (b.payout_id === null || b.payout_id === undefined)
        ) {
          b.payout_id = Number(payoutId);
          updatedIds.push({ id: b.id });
        }
      }
      return { rows: updatedIds };
    }

    if (sql.startsWith('DELETE FROM driver_payouts WHERE id = $1')) {
      const id = Number(params[0]);
      const idx = driverPayouts.findIndex((p) => p.id === id);
      if (idx !== -1) driverPayouts.splice(idx, 1);
      return { rows: [] };
    }

    if (sql.includes('FROM driver_payouts WHERE id = $1')) {
      const id = Number(params[0]);
      const payout = driverPayouts.find((p) => p.id === id);
      return { rows: payout ? [{ id: payout.id, status: payout.status }] : [] };
    }

    if (sql.startsWith('UPDATE driver_payouts SET status = $1')) {
      const [status, utrReference, notes, payoutId] = params;
      const payout = driverPayouts.find(
        (p) =>
          p.id === Number(payoutId) &&
          (p.status === 'processing' || p.status === 'on_hold')
      );
      if (!payout) return { rows: [] };
      const now = new Date().toISOString();
      payout.status = status;
      if (utrReference) payout.utr_reference = utrReference;
      if (notes) payout.notes = notes;
      if (status === 'paid' && !payout.settled_at) {
        payout.settled_at = now;
      }
      payout.updated_at = now;
      return { rows: [{ ...payout }] };
    }

    if (sql.startsWith('UPDATE bookings SET payout_id = NULL WHERE payout_id = $1')) {
      const payoutId = Number(params[0]);
      for (const b of bookings) {
        if (b.payout_id === payoutId) {
          b.payout_id = null;
        }
      }
      return { rows: [] };
    }

    // --- ADMIN STATS & BOOKINGS ---
    if (sql.includes('AS total_customers')) {
      const revenueBookings = bookings.filter(
        (b) => b.status === 'delivered' || b.payment_status === 'paid'
      );
      const collectedBookings = bookings.filter((b) => b.payment_status === 'paid');
      const pendingRevBookings = bookings.filter(
        (b) => b.status === 'delivered' && b.payment_status !== 'paid'
      );
      const avgRating =
        ratings.length > 0
          ? Number(
              (ratings.reduce((acc, r) => acc + r.rating, 0) / ratings.length).toFixed(1)
            )
          : 0;
      return {
        rows: [
          {
            total_customers: users.filter((u) => u.role === 'customer').length,
            total_drivers: users.filter((u) => u.role === 'driver').length,
            verified_drivers: users.filter(
              (u) =>
                u.role === 'driver' &&
                u.is_verified &&
                u.verification_status === 'approved'
            ).length,
            pending_drivers: users.filter(
              (u) => u.role === 'driver' && u.verification_status === 'pending'
            ).length,
            total_bookings: bookings.length,
            active_bookings: bookings.filter(
              (b) => b.status !== 'delivered' && b.status !== 'cancelled'
            ).length,
            pending_bookings: bookings.filter((b) => b.status === 'pending').length,
            delivered_bookings: bookings.filter((b) => b.status === 'delivered').length,
            cancelled_bookings: bookings.filter((b) => b.status === 'cancelled').length,
            total_revenue: revenueBookings.reduce(
              (acc, b) => acc + (Number(b.estimated_fare) || 0),
              0
            ),
            collected_revenue: collectedBookings.reduce(
              (acc, b) => acc + (Number(b.estimated_fare) || 0),
              0
            ),
            pending_revenue: pendingRevBookings.reduce(
              (acc, b) => acc + (Number(b.estimated_fare) || 0),
              0
            ),
            total_ratings: ratings.length,
            avg_driver_rating: avgRating,
          },
        ],
      };
    }

    if (sql.includes('GROUP BY vehicle_type')) {
      const map = new Map();
      for (const b of bookings) {
        const key = b.vehicle_type || 'tata_ace';
        const cur = map.get(key) || {
          vehicle_type: key,
          booking_count: 0,
          delivered_count: 0,
          revenue: 0,
        };
        cur.booking_count += 1;
        if (b.status === 'delivered') cur.delivered_count += 1;
        if (b.status === 'delivered' || b.payment_status === 'paid') {
          cur.revenue += Number(b.estimated_fare) || 0;
        }
        map.set(key, cur);
      }
      return {
        rows: Array.from(map.values()).sort(
          (a, b) => b.booking_count - a.booking_count
        ),
      };
    }

    if (sql.includes('AS active_trips') && sql.includes("WHERE u.role = 'driver'")) {
      const rank = { pending: 0, approved: 1, rejected: 2 };
      const rows = users
        .filter((u) => u.role === 'driver')
        .sort((a, b) => {
          const ra = rank[a.verification_status] ?? 2;
          const rb = rank[b.verification_status] ?? 2;
          if (ra !== rb) return ra - rb;
          return new Date(b.created_at) - new Date(a.created_at);
        })
        .map((u) => {
          const k = kycDocs.find((doc) => doc.driver_id === u.id);
          const driverRatings = ratings.filter((r) => r.driver_id === u.id);
          const avg =
            driverRatings.length > 0
              ? Number(
                  (
                    driverRatings.reduce((acc, r) => acc + r.rating, 0) /
                    driverRatings.length
                  ).toFixed(1)
                )
              : 0;
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            is_verified: u.is_verified,
            verification_status: u.verification_status,
            created_at: u.created_at,
            license_number: k?.license_number || null,
            vehicle_type: k?.vehicle_type || null,
            vehicle_number: k?.vehicle_number || null,
            id_proof_type: k?.id_proof_type || null,
            id_proof_number: k?.id_proof_number || null,
            license_image_data: k?.license_image_data || null,
            rc_image_data: k?.rc_image_data || null,
            review_notes: k?.review_notes || null,
            kyc_submitted_at: k?.submitted_at || null,
            completed_trips: bookings.filter(
              (b) => b.driver_id === u.id && b.status === 'delivered'
            ).length,
            active_trips: bookings.filter(
              (b) =>
                b.driver_id === u.id &&
                (b.status === 'accepted' || b.status === 'picked_up')
            ).length,
            rating_count: driverRatings.length,
            avg_rating: avg,
          };
        });
      return { rows };
    }

    if (sql.includes('AS total_spent') && sql.includes("WHERE u.role = 'customer'")) {
      const rows = users
        .filter((u) => u.role === 'customer')
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((u) => {
          const custBookings = bookings.filter((b) => b.customer_id === u.id);
          return {
            id: u.id,
            name: u.name,
            email: u.email,
            phone: u.phone,
            referral_code: u.referral_code || null,
            referral_credits: Number(u.referral_credits) || 0,
            created_at: u.created_at,
            total_bookings: custBookings.length,
            delivered_bookings: custBookings.filter((b) => b.status === 'delivered')
              .length,
            total_spent: custBookings
              .filter((b) => b.status === 'delivered' || b.payment_status === 'paid')
              .reduce((acc, b) => acc + (Number(b.estimated_fare) || 0), 0),
          };
        });
      return { rows };
    }

    if (sql.includes('FROM bookings b JOIN users c')) {
      const limit = Number(params[0]) || 100;
      const rows = [...bookings]
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, limit)
        .map((b) => {
          const customer = users.find((u) => u.id === b.customer_id);
          const driver = users.find((u) => u.id === b.driver_id);
          return {
            id: b.id,
            status: b.status,
            estimated_fare: b.estimated_fare,
            referral_discount: b.referral_discount || 0,
            vehicle_type: b.vehicle_type,
            goods_category: b.goods_category,
            approx_weight: b.approx_weight,
            payment_status: b.payment_status,
            payment_method: b.payment_method,
            pickup_address: b.pickup_address,
            drop_address: b.drop_address,
            created_at: b.created_at,
            driver_id: b.driver_id || null,
            customer_name: customer ? customer.name : 'Unknown',
            customer_phone: customer ? customer.phone : null,
            driver_name: driver ? driver.name : null,
            driver_phone: driver ? driver.phone : null,
          };
        });
      return { rows };
    }

    // --- BOOKINGS ---
    if (sql.startsWith('INSERT INTO bookings')) {
      const [
        customer_id,
        pickup_address,
        drop_address,
        pickup_lat,
        pickup_lng,
        drop_lat,
        drop_lng,
        goods_category,
        approx_weight,
        is_fragile,
        vehicle_type,
        estimated_fare,
        pickup_otp,
        delivery_otp,
        referral_discount,
        scheduled_at,
        rawStops,
      ] = params;
      let parsedStops = [];
      if (Array.isArray(rawStops)) {
        parsedStops = rawStops;
      } else if (typeof rawStops === 'string' && rawStops.trim()) {
        try {
          const decoded = JSON.parse(rawStops);
          if (Array.isArray(decoded)) parsedStops = decoded;
        } catch {
          parsedStops = [];
        }
      }
      const booking = {
        id: nextBookingId++,
        customer_id: Number(customer_id),
        driver_id: null,
        pickup_address,
        drop_address,
        pickup_lat,
        pickup_lng,
        drop_lat,
        drop_lng,
        goods_category,
        approx_weight,
        is_fragile,
        vehicle_type,
        estimated_fare,
        referral_discount: Number(referral_discount) || 0,
        pickup_otp: pickup_otp || null,
        delivery_otp: delivery_otp || null,
        scheduled_at: scheduled_at || null,
        stops: parsedStops,
        share_token: null,
        sos_active: false,
        sos_triggered_at: null,
        status: 'pending',
        payment_status: 'pending',
        payment_method: null,
        payment_order_id: null,
        payment_transaction_id: null,
        payment_reference: null,
        pickup_arrived_notified_at: null,
        paid_at: null,
        payout_id: null,
        created_at: new Date().toISOString(),
      };
      bookings.push(booking);
      return { rows: [{ ...booking }] };
    }

    if (sql.includes('FROM bookings WHERE customer_id = $1')) {
      const customerId = Number(params[0]);
      const rows = bookings
        .filter((b) => b.customer_id === customerId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((b) => ({ ...b }));
      return { rows };
    }

    if (sql.includes("FROM bookings WHERE status = 'pending' AND driver_id IS NULL")) {
      const rows = bookings
        .filter((b) => b.status === 'pending' && b.driver_id === null)
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        .map((b) => ({ ...b }));
      return { rows };
    }

    if (sql.includes("SET driver_id = $1, status = 'accepted'")) {
      const driverId = Number(params[0]);
      const bookingId = Number(params[1]);
      const hasActive = bookings.some(
        (b) => b.driver_id === driverId && (b.status === 'accepted' || b.status === 'picked_up')
      );
      if (hasActive) return { rows: [] };
      const booking = bookings.find(
        (b) => b.id === bookingId && b.status === 'pending' && b.driver_id === null
      );
      if (!booking) return { rows: [] };
      booking.driver_id = driverId;
      booking.status = 'accepted';
      return { rows: [{ ...booking }] };
    }

    if (sql.includes('UPDATE bookings SET status = $1 WHERE id = $2 AND driver_id = $3')) {
      const [newStatus, bookingId, driverId] = params;
      const booking = bookings.find(
        (b) =>
          b.id === Number(bookingId) &&
          b.driver_id === Number(driverId) &&
          ((b.status === 'accepted' && newStatus === 'picked_up') ||
            (b.status === 'picked_up' && newStatus === 'delivered'))
      );
      if (!booking) return { rows: [] };
      booking.status = newStatus;
      return { rows: [{ ...booking }] };
    }

    if (sql.includes("UPDATE bookings SET status = 'cancelled'")) {
      const bookingId = Number(params[0]);
      const customerId = params[1] !== undefined ? Number(params[1]) : undefined;
      const booking = bookings.find(
        (b) =>
          b.id === bookingId &&
          (customerId === undefined || b.customer_id === customerId) &&
          (b.status === 'pending' || b.status === 'accepted')
      );
      if (!booking) return { rows: [] };
      booking.status = 'cancelled';
      return { rows: [{ ...booking }] };
    }

    if (sql.includes("SET payment_status = 'paid'")) {
      const [paymentMethod, bookingId, driverId] = params;
      const booking = bookings.find(
        (b) =>
          b.id === Number(bookingId) &&
          b.driver_id === Number(driverId) &&
          b.status === 'delivered' &&
          b.payment_status === 'pending'
      );
      if (!booking) return { rows: [] };
      booking.payment_status = 'paid';
      booking.payment_method = paymentMethod;
      booking.paid_at = new Date().toISOString();
      return { rows: [{ ...booking }] };
    }

    if (sql.includes("FROM bookings WHERE driver_id = $1 AND status IN ('accepted', 'picked_up')")) {
      const driverId = Number(params[0]);
      const active = bookings
        .filter(
          (b) => b.driver_id === driverId && (b.status === 'accepted' || b.status === 'picked_up')
        )
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0];
      return {
        rows: active
          ? [
              {
                id: active.id,
                customer_id: active.customer_id,
                status: active.status,
                pickup_lat: active.pickup_lat,
                pickup_lng: active.pickup_lng,
                pickup_address: active.pickup_address,
                pickup_arrived_notified_at: active.pickup_arrived_notified_at || null,
              },
            ]
          : [],
      };
    }

    if (sql.includes('SET pickup_arrived_notified_at = NOW()')) {
      const bookingId = Number(params[0]);
      const booking = bookings.find(
        (b) =>
          b.id === bookingId &&
          b.status === 'accepted' &&
          !b.pickup_arrived_notified_at
      );
      if (!booking) return { rows: [] };
      booking.pickup_arrived_notified_at = new Date().toISOString();
      return { rows: [{ ...booking }] };
    }

    if (sql.includes("AS completed_trips FROM bookings WHERE driver_id = $1")) {
      const driverId = Number(params[0]);
      const count = bookings.filter(
        (b) => b.driver_id === driverId && b.status === 'delivered'
      ).length;
      return { rows: [{ completed_trips: count }] };
    }

    if (sql.includes('FROM bookings WHERE driver_id = $1')) {
      const driverId = Number(params[0]);
      const rows = bookings
        .filter((b) => b.driver_id === driverId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((b) => ({ ...b }));
      return { rows };
    }

    if (sql.includes('SET payment_order_id = $1')) {
      const [paymentOrderId, bookingId, customerId] = params;
      const booking = bookings.find(
        (b) =>
          b.id === Number(bookingId) &&
          b.customer_id === Number(customerId) &&
          b.status !== 'cancelled' &&
          b.payment_status !== 'paid'
      );
      if (!booking) return { rows: [] };
      booking.payment_order_id = paymentOrderId;
      return { rows: [{ ...booking }] };
    }

    if (sql.includes('payment_transaction_id = $1')) {
      const [transactionId, bookingId, customerId] = params;
      const booking = bookings.find(
        (b) =>
          b.id === Number(bookingId) &&
          b.customer_id === Number(customerId) &&
          b.status !== 'cancelled' &&
          b.payment_status !== 'paid'
      );
      if (!booking) return { rows: [] };
      booking.payment_status = 'paid';
      booking.payment_method = 'online';
      booking.payment_transaction_id = transactionId;
      booking.paid_at = new Date().toISOString();
      return { rows: [{ ...booking }] };
    }

    if (sql.includes('SET payment_reference = $1')) {
      const [paymentReference, bookingId, customerId] = params;
      const booking = bookings.find(
        (b) =>
          b.id === Number(bookingId) &&
          b.customer_id === Number(customerId) &&
          b.status !== 'cancelled' &&
          b.payment_status !== 'paid'
      );
      if (!booking) return { rows: [] };
      booking.payment_reference = paymentReference;
      return { rows: [{ ...booking }] };
    }

    if (sql.includes('FROM bookings WHERE id = $1 AND driver_id = $2')) {
      const bookingId = Number(params[0]);
      const driverId = Number(params[1]);
      const booking = bookings.find(
        (b) => b.id === bookingId && b.driver_id === driverId
      );
      return { rows: booking ? [{ ...booking }] : [] };
    }

    if (sql.includes('FROM bookings WHERE id = $1')) {
      const bookingId = Number(params[0]);
      const customerId = params[1] !== undefined ? Number(params[1]) : undefined;
      const booking = bookings.find(
        (b) => b.id === bookingId && (customerId === undefined || b.customer_id === customerId)
      );
      return { rows: booking ? [{ ...booking }] : [] };
    }

    // --- RATINGS ---
    if (sql.startsWith('INSERT INTO ratings')) {
      const [booking_id, customer_id, driver_id, rating, comment] = params;
      const entry = {
        id: nextRatingId++,
        booking_id: Number(booking_id),
        customer_id: Number(customer_id),
        driver_id: Number(driver_id),
        rating: Number(rating),
        comment: comment || null,
        created_at: new Date().toISOString(),
      };
      ratings.push(entry);
      return { rows: [{ ...entry }] };
    }

    if (sql.includes('FROM ratings WHERE booking_id = $1')) {
      const bookingId = Number(params[0]);
      const entry = ratings.find((r) => r.booking_id === bookingId);
      return { rows: entry ? [{ ...entry }] : [] };
    }

    if (sql.includes('FROM ratings WHERE driver_id = $1 ORDER BY created_at DESC')) {
      const driverId = Number(params[0]);
      const limit = Number(params[1]) || 3;
      const rows = ratings
        .filter((r) => r.driver_id === driverId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, limit)
        .map(({ id, rating, comment, created_at }) => ({
          id,
          rating,
          comment,
          created_at,
        }));
      return { rows };
    }

    if (sql.includes('FROM ratings WHERE driver_id = $1')) {
      const driverId = Number(params[0]);
      const driverRatings = ratings.filter((r) => r.driver_id === driverId);
      const count = driverRatings.length;
      const avg =
        count > 0
          ? Number(
              (driverRatings.reduce((acc, r) => acc + r.rating, 0) / count).toFixed(1)
            )
          : 0;
      return { rows: [{ rating_count: count, avg_rating: avg }] };
    }

    // --- PUSH SUBSCRIPTIONS ---
    if (sql.startsWith('INSERT INTO push_subscriptions')) {
      const [userId, endpoint, p256dh, auth, userAgent] = params;
      const now = new Date().toISOString();
      const existing = pushSubscriptions.find((s) => s.endpoint === endpoint);
      if (existing) {
        existing.user_id = Number(userId);
        existing.p256dh = p256dh;
        existing.auth = auth;
        existing.user_agent = userAgent || null;
        existing.updated_at = now;
        return { rows: [{ ...existing }] };
      }
      const sub = {
        id: nextPushSubId++,
        user_id: Number(userId),
        endpoint,
        p256dh,
        auth,
        user_agent: userAgent || null,
        created_at: now,
        updated_at: now,
      };
      pushSubscriptions.push(sub);
      return { rows: [{ ...sub }] };
    }

    if (sql.includes('FROM push_subscriptions WHERE user_id = $1')) {
      const userId = Number(params[0]);
      return {
        rows: pushSubscriptions
          .filter((s) => s.user_id === userId)
          .map((s) => ({ ...s })),
      };
    }

    if (sql.includes('DELETE FROM push_subscriptions WHERE endpoint = $1 AND user_id = $2')) {
      const [endpoint, userId] = params;
      const idx = pushSubscriptions.findIndex(
        (s) => s.endpoint === endpoint && s.user_id === Number(userId)
      );
      if (idx !== -1) {
        const [removed] = pushSubscriptions.splice(idx, 1);
        return { rows: [{ ...removed }] };
      }
      return { rows: [] };
    }

    if (sql.includes('DELETE FROM push_subscriptions WHERE endpoint = $1')) {
      const [endpoint] = params;
      const idx = pushSubscriptions.findIndex((s) => s.endpoint === endpoint);
      if (idx !== -1) {
        const [removed] = pushSubscriptions.splice(idx, 1);
        return { rows: [{ ...removed }] };
      }
      return { rows: [] };
    }

    // --- NOTIFICATIONS ---
    if (sql.startsWith('INSERT INTO notifications')) {
      const [userId, bookingId, eventType, title, body, targetUrl] = params;
      const item = {
        id: nextNotificationId++,
        user_id: Number(userId),
        booking_id: bookingId !== null && bookingId !== undefined ? Number(bookingId) : null,
        event_type: eventType,
        title,
        body,
        target_url: targetUrl || '/',
        is_read: false,
        created_at: new Date().toISOString(),
      };
      notifications.push(item);
      return { rows: [{ ...item }] };
    }

    if (sql.includes('FROM notifications WHERE user_id = $1')) {
      const userId = Number(params[0]);
      const limit = Number(params[1]) || 30;
      const rows = notifications
        .filter((n) => n.user_id === userId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .slice(0, limit)
        .map((n) => ({ ...n }));
      return { rows };
    }

    if (sql.includes('UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2')) {
      const [id, userId] = params;
      const item = notifications.find(
        (n) => n.id === Number(id) && n.user_id === Number(userId)
      );
      if (!item) return { rows: [] };
      item.is_read = true;
      return { rows: [{ ...item }] };
    }

    if (sql.includes('UPDATE notifications SET is_read = true WHERE user_id = $1')) {
      const userId = Number(params[0]);
      let updated = 0;
      for (const n of notifications) {
        if (n.user_id === userId && !n.is_read) {
          n.is_read = true;
          updated += 1;
        }
      }
      return { rows: [], rowCount: updated };
    }

    // --- NOTIFICATION PREFERENCES ---
    if (sql.includes('FROM notification_preferences WHERE user_id = $1')) {
      const userId = Number(params[0]);
      const existing = notificationPreferences.get(userId);
      return { rows: existing ? [{ ...existing }] : [] };
    }

    if (sql.startsWith('INSERT INTO notification_preferences')) {
      const [
        userId,
        driver_assigned,
        driver_arriving,
        delivery_progress,
        cancellations,
        payments,
        nearby_loads,
      ] = params;
      const record = {
        user_id: Number(userId),
        driver_assigned: Boolean(driver_assigned),
        driver_arriving: Boolean(driver_arriving),
        delivery_progress: Boolean(delivery_progress),
        cancellations: Boolean(cancellations),
        payments: Boolean(payments),
        nearby_loads: Boolean(nearby_loads),
        updated_at: new Date().toISOString(),
      };
      notificationPreferences.set(Number(userId), record);
      return { rows: [{ ...record }] };
    }

    // --- REFERRALS ---
    if (sql.includes('UPDATE users SET referral_code = $1 WHERE id = $2')) {
      const [code, userId] = params;
      const user = users.find((u) => u.id === Number(userId));
      if (!user) return { rows: [] };
      if (!user.referral_code) {
        user.referral_code = code;
      }
      return {
        rows: [
          {
            id: user.id,
            referral_code: user.referral_code,
            referral_credits: Number(user.referral_credits) || 0,
            referred_by_user_id: user.referred_by_user_id || null,
          },
        ],
      };
    }

    if (sql.includes('FROM users WHERE UPPER(referral_code) = UPPER($1)')) {
      const target = String(params[0] || '').toUpperCase();
      const user = users.find(
        (u) => u.referral_code && u.referral_code.toUpperCase() === target
      );
      return {
        rows: user
          ? [
              {
                id: user.id,
                name: user.name,
                role: user.role,
                referral_code: user.referral_code,
                referral_credits: Number(user.referral_credits) || 0,
              },
            ]
          : [],
      };
    }

    if (sql.includes('SET referred_by_user_id = $1, referral_credits = COALESCE(referral_credits, 0) + $2')) {
      const [referrerId, refereeReward, refereeId] = params;
      const user = users.find(
        (u) => u.id === Number(refereeId) && !u.referred_by_user_id
      );
      if (!user) return { rows: [] };
      user.referred_by_user_id = Number(referrerId);
      user.referral_credits = (Number(user.referral_credits) || 0) + Number(refereeReward);
      return {
        rows: [
          {
            id: user.id,
            referred_by_user_id: user.referred_by_user_id,
            referral_credits: user.referral_credits,
          },
        ],
      };
    }

    if (sql.includes('SET referral_credits = COALESCE(referral_credits, 0) + $1 WHERE id = $2')) {
      const [amount, userId] = params;
      const user = users.find((u) => u.id === Number(userId));
      if (!user) return { rows: [] };
      user.referral_credits = (Number(user.referral_credits) || 0) + Number(amount);
      return { rows: [{ id: user.id, referral_credits: user.referral_credits }] };
    }

    if (sql.includes('SET referral_credits = referral_credits - $1 WHERE id = $2 AND COALESCE(referral_credits, 0) >= $1')) {
      const [amount, userId] = params;
      const amt = Number(amount);
      const user = users.find(
        (u) => u.id === Number(userId) && (Number(user.referral_credits) || 0) >= amt
      );
      if (!user) return { rows: [] };
      user.referral_credits = (Number(user.referral_credits) || 0) - amt;
      return { rows: [{ id: user.id, referral_credits: user.referral_credits }] };
    }

    if (sql.startsWith('INSERT INTO referrals')) {
      const [referrerId, refereeId, referralCode, referrerReward, refereeReward] = params;
      const exists = referrals.find((r) => r.referee_id === Number(refereeId));
      if (exists) return { rows: [] };
      const entry = {
        id: nextReferralId++,
        referrer_id: Number(referrerId),
        referee_id: Number(refereeId),
        referral_code: referralCode,
        referrer_reward: Number(referrerReward),
        referee_reward: Number(refereeReward),
        status: 'credited',
        created_at: new Date().toISOString(),
      };
      referrals.push(entry);
      return { rows: [{ ...entry }] };
    }

    if (sql.includes('FROM referrals r JOIN users u ON u.id = r.referee_id WHERE r.referrer_id = $1')) {
      const referrerId = Number(params[0]);
      const rows = referrals
        .filter((r) => r.referrer_id === referrerId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((r) => {
          const referee = users.find((u) => u.id === r.referee_id);
          return {
            id: r.id,
            referee_name: referee?.name || 'MiniLoad User',
            referee_role: referee?.role || 'customer',
            referrer_reward: r.referrer_reward,
            status: r.status,
            created_at: r.created_at,
          };
        });
      return { rows };
    }

    if (sql.includes('FROM referrals r JOIN users u ON u.id = r.referrer_id WHERE r.referee_id = $1')) {
      const refereeId = Number(params[0]);
      const match = referrals.find((r) => r.referee_id === refereeId);
      if (!match) return { rows: [] };
      const referrer = users.find((u) => u.id === match.referrer_id);
      return {
        rows: [
          {
            id: match.id,
            referrer_name: referrer?.name || 'MiniLoad Member',
            referral_code: match.referral_code,
            referee_reward: match.referee_reward,
            created_at: match.created_at,
          },
        ],
      };
    }

    if (sql.includes('COALESCE(SUM(referral_discount), 0) AS total_used')) {
      const customerId = Number(params[0]);
      const totalUsed = bookings
        .filter((b) => b.customer_id === customerId && b.status !== 'cancelled')
        .reduce((sum, b) => sum + (Number(b.referral_discount) || 0), 0);
      return { rows: [{ total_used: totalUsed }] };
    }

    // --- PASSWORD RESET TOKENS ---
    if (sql.startsWith('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1')) {
      const userId = Number(params[0]);
      const now = new Date().toISOString();
      passwordResetTokens.forEach((t) => {
        if (t.user_id === userId && !t.used_at) {
          t.used_at = now;
        }
      });
      return { rows: [] };
    }

    if (sql.startsWith('INSERT INTO password_reset_tokens')) {
      const [userId, codeHash, expiresAt, issuedBy] = params;
      const entry = {
        id: nextResetTokenId++,
        user_id: Number(userId),
        code_hash: codeHash,
        expires_at: expiresAt instanceof Date ? expiresAt.toISOString() : String(expiresAt),
        attempts: 0,
        used_at: null,
        issued_by: issuedBy || 'self',
        created_at: new Date().toISOString(),
      };
      passwordResetTokens.push(entry);
      return { rows: [{ ...entry }] };
    }

    if (sql.includes('FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL')) {
      const userId = Number(params[0]);
      const active = passwordResetTokens
        .filter((t) => t.user_id === userId && !t.used_at)
        .sort((a, b) => b.id - a.id);
      return { rows: active.length ? [{ ...active[0] }] : [] };
    }

    if (sql.startsWith('UPDATE password_reset_tokens SET attempts = COALESCE(attempts, 0) + 1 WHERE id = $1')) {
      const tokenId = Number(params[0]);
      const entry = passwordResetTokens.find((t) => t.id === tokenId);
      if (!entry) return { rows: [] };
      entry.attempts = (Number(entry.attempts) || 0) + 1;
      return { rows: [{ id: entry.id, attempts: entry.attempts }] };
    }

    if (sql.startsWith('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = $1')) {
      const tokenId = Number(params[0]);
      const entry = passwordResetTokens.find((t) => t.id === tokenId);
      if (!entry) return { rows: [] };
      entry.used_at = new Date().toISOString();
      return { rows: [{ id: entry.id, used_at: entry.used_at }] };
    }

    // --- USER RECOVERY CODES ---
    if (sql.startsWith('DELETE FROM user_recovery_codes WHERE user_id = $1')) {
      const userId = Number(params[0]);
      for (let i = userRecoveryCodes.length - 1; i >= 0; i -= 1) {
        if (userRecoveryCodes[i].user_id === userId) {
          userRecoveryCodes.splice(i, 1);
        }
      }
      return { rows: [] };
    }

    if (sql.startsWith('INSERT INTO user_recovery_codes')) {
      const [userId, codeHash] = params;
      const entry = {
        id: nextRecoveryCodeId++,
        user_id: Number(userId),
        code_hash: codeHash,
        used_at: null,
        created_at: new Date().toISOString(),
      };
      userRecoveryCodes.push(entry);
      return { rows: [{ id: entry.id, created_at: entry.created_at }] };
    }

    if (sql.includes('FROM user_recovery_codes WHERE user_id = $1 AND used_at IS NULL')) {
      const userId = Number(params[0]);
      const rows = userRecoveryCodes
        .filter((c) => c.user_id === userId && !c.used_at)
        .map((c) => ({ ...c }));
      return { rows };
    }

    if (sql.includes('AS total_count') && sql.includes('FROM user_recovery_codes')) {
      const userId = Number(params[0]);
      const all = userRecoveryCodes.filter((c) => c.user_id === userId);
      const remaining = all.filter((c) => !c.used_at);
      const lastGeneratedAt = all.length
        ? all.reduce((max, c) => (c.created_at > max ? c.created_at : max), all[0].created_at)
        : null;
      return {
        rows: [
          {
            total_count: all.length,
            remaining_count: remaining.length,
            last_generated_at: lastGeneratedAt,
          },
        ],
      };
    }

    if (sql.startsWith('UPDATE user_recovery_codes SET used_at = NOW() WHERE id = $1')) {
      const codeId = Number(params[0]);
      const entry = userRecoveryCodes.find((c) => c.id === codeId && !c.used_at);
      if (!entry) return { rows: [] };
      entry.used_at = new Date().toISOString();
      return { rows: [{ id: entry.id, used_at: entry.used_at }] };
    }

    // --- SHARE TOKEN & SOS ON BOOKINGS ---
    if (sql.startsWith('UPDATE bookings SET share_token = $1 WHERE id = $2 AND customer_id = $3')) {
      const [token, bookingId, customerId] = params;
      const booking = bookings.find(
        (b) => b.id === Number(bookingId) && b.customer_id === Number(customerId)
      );
      if (!booking) return { rows: [] };
      booking.share_token = token;
      return { rows: [{ ...booking }] };
    }

    if (sql.startsWith('UPDATE bookings SET share_token = NULL WHERE id = $1 AND customer_id = $2')) {
      const [bookingId, customerId] = params;
      const booking = bookings.find(
        (b) => b.id === Number(bookingId) && b.customer_id === Number(customerId)
      );
      if (!booking) return { rows: [] };
      booking.share_token = null;
      return { rows: [{ ...booking }] };
    }

    if (sql.includes('FROM bookings WHERE share_token = $1')) {
      const token = String(params[0] || '');
      const booking = bookings.find((b) => b.share_token && b.share_token === token);
      return { rows: booking ? [{ ...booking }] : [] };
    }

    if (sql.startsWith('UPDATE bookings SET sos_active = TRUE, sos_triggered_at = NOW() WHERE id = $1')) {
      const bookingId = Number(params[0]);
      const booking = bookings.find((b) => b.id === bookingId);
      if (!booking) return { rows: [] };
      booking.sos_active = true;
      booking.sos_triggered_at = new Date().toISOString();
      return { rows: [{ ...booking }] };
    }

    if (sql.includes("SELECT id FROM users WHERE role = 'admin'")) {
      return {
        rows: users.filter((u) => u.role === 'admin').map((u) => ({ id: u.id })),
      };
    }

    // --- SAVED ADDRESSES ---
    if (sql.includes('FROM saved_addresses WHERE user_id = $1')) {
      const userId = Number(params[0]);
      const rows = savedAddresses
        .filter((a) => a.user_id === userId)
        .sort((a, b) => {
          if (Boolean(b.is_default) !== Boolean(a.is_default)) {
            return Number(Boolean(b.is_default)) - Number(Boolean(a.is_default));
          }
          return new Date(b.updated_at) - new Date(a.updated_at);
        })
        .map((a) => ({ ...a }));
      return { rows };
    }

    if (sql.startsWith('UPDATE saved_addresses SET is_default = FALSE WHERE user_id = $1')) {
      const userId = Number(params[0]);
      for (const addr of savedAddresses) {
        if (addr.user_id === userId) addr.is_default = false;
      }
      return { rows: [] };
    }

    if (sql.startsWith('INSERT INTO saved_addresses')) {
      const [
        user_id,
        label,
        tag,
        address,
        latitude,
        longitude,
        pincode,
        contact_name,
        contact_phone,
        is_default,
      ] = params;
      const now = new Date().toISOString();
      const entry = {
        id: nextSavedAddressId++,
        user_id: Number(user_id),
        label,
        tag: tag || 'other',
        address,
        latitude: Number(latitude),
        longitude: Number(longitude),
        pincode: pincode || null,
        contact_name: contact_name || null,
        contact_phone: contact_phone || null,
        is_default: Boolean(is_default),
        created_at: now,
        updated_at: now,
      };
      savedAddresses.push(entry);
      return { rows: [{ ...entry }] };
    }

    if (sql.startsWith('UPDATE saved_addresses SET label = $1')) {
      const [
        label,
        tag,
        address,
        latitude,
        longitude,
        pincode,
        contact_name,
        contact_phone,
        is_default,
        id,
        userId,
      ] = params;
      const entry = savedAddresses.find(
        (a) => a.id === Number(id) && a.user_id === Number(userId)
      );
      if (!entry) return { rows: [] };
      entry.label = label;
      entry.tag = tag || 'other';
      entry.address = address;
      entry.latitude = Number(latitude);
      entry.longitude = Number(longitude);
      entry.pincode = pincode || null;
      entry.contact_name = contact_name || null;
      entry.contact_phone = contact_phone || null;
      entry.is_default = Boolean(is_default);
      entry.updated_at = new Date().toISOString();
      return { rows: [{ ...entry }] };
    }

    if (sql.startsWith('DELETE FROM saved_addresses WHERE id = $1 AND user_id = $2')) {
      const [id, userId] = params;
      const idx = savedAddresses.findIndex(
        (a) => a.id === Number(id) && a.user_id === Number(userId)
      );
      if (idx === -1) return { rows: [] };
      const [removed] = savedAddresses.splice(idx, 1);
      return { rows: [{ id: removed.id }] };
    }

    // --- SOS ALERTS ---
    if (sql.startsWith('INSERT INTO sos_alerts')) {
      const [booking_id, triggered_by_user_id, triggered_by_role, latitude, longitude, note] = params;
      const entry = {
        id: nextSosAlertId++,
        booking_id: Number(booking_id),
        triggered_by_user_id: Number(triggered_by_user_id),
        triggered_by_role,
        latitude: latitude !== null && latitude !== undefined ? Number(latitude) : null,
        longitude: longitude !== null && longitude !== undefined ? Number(longitude) : null,
        note: note || null,
        status: 'open',
        created_at: new Date().toISOString(),
      };
      sosAlerts.push(entry);
      return { rows: [{ ...entry }] };
    }

    if (sql.includes('FROM sos_alerts WHERE booking_id = $1')) {
      const bookingId = Number(params[0]);
      const rows = sosAlerts
        .filter((s) => s.booking_id === bookingId)
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
        .map((s) => ({ ...s }));
      return { rows };
    }

    // --- DRIVER SHIFT GOALS ---
    if (sql.includes('FROM driver_shift_goals WHERE driver_id = $1')) {
      const driverId = Number(params[0]);
      const existing = driverShiftGoals.get(driverId);
      return { rows: existing ? [{ ...existing }] : [] };
    }

    if (sql.startsWith('INSERT INTO driver_shift_goals')) {
      const [driver_id, daily_target_inr, daily_trips_target] = params;
      const entry = {
        driver_id: Number(driver_id),
        daily_target_inr: Number(daily_target_inr),
        daily_trips_target: Number(daily_trips_target),
        updated_at: new Date().toISOString(),
      };
      driverShiftGoals.set(entry.driver_id, entry);
      return { rows: [{ ...entry }] };
    }

    return { rows: [] };
  }
};

let pool;

if (process.env.DATABASE_URL) {
  try {
    pool = new Pool({
      connectionString: process.env.DATABASE_URL,
    });
    pool.on('connect', () => {
      console.log('⚡ Connected to Cloud Database via HTTP/WebSockets');
    });
  } catch (err) {
    console.warn('[AI Studio] Failed to initialize database pool, using mock:', err.message);
    pool = createMockPool();
  }
} else {
  pool = createMockPool();
}

export default pool;