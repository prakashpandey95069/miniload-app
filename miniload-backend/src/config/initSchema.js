import pool from './db.js';

/**
 * Ensures Phase 2 schema additions (handover OTPs, payment verification columns,
 * and driver_kyc_documents table) exist on live PostgreSQL databases without
 * altering existing data. Safe to run idempotently on every server boot.
 */
export const ensureSchemaMigrations = async () => {
  if (!process.env.DATABASE_URL) {
    return;
  }

  try {
    await pool.query(`
      ALTER TABLE bookings
        ADD COLUMN IF NOT EXISTS pickup_otp VARCHAR(6),
        ADD COLUMN IF NOT EXISTS delivery_otp VARCHAR(6),
        ADD COLUMN IF NOT EXISTS payment_order_id VARCHAR(120),
        ADD COLUMN IF NOT EXISTS payment_transaction_id VARCHAR(120),
        ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(120),
        ADD COLUMN IF NOT EXISTS pickup_arrived_notified_at TIMESTAMP;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS driver_kyc_documents (
        id SERIAL PRIMARY KEY,
        driver_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        license_number VARCHAR(64) NOT NULL,
        vehicle_type VARCHAR(32) NOT NULL,
        vehicle_number VARCHAR(32) NOT NULL,
        id_proof_type VARCHAR(32) NOT NULL,
        id_proof_number VARCHAR(64) NOT NULL,
        license_image_data TEXT,
        rc_image_data TEXT,
        review_notes TEXT,
        submitted_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        endpoint TEXT UNIQUE NOT NULL,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent VARCHAR(255),
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_id
      ON push_subscriptions (user_id);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
        event_type VARCHAR(64) NOT NULL,
        title VARCHAR(160) NOT NULL,
        body TEXT NOT NULL,
        target_url VARCHAR(255) NOT NULL DEFAULT '/',
        is_read BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_notifications_user_created
      ON notifications (user_id, created_at DESC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS notification_preferences (
        user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        driver_assigned BOOLEAN NOT NULL DEFAULT TRUE,
        driver_arriving BOOLEAN NOT NULL DEFAULT TRUE,
        delivery_progress BOOLEAN NOT NULL DEFAULT TRUE,
        cancellations BOOLEAN NOT NULL DEFAULT TRUE,
        payments BOOLEAN NOT NULL DEFAULT TRUE,
        nearby_loads BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS referral_code VARCHAR(16) UNIQUE,
        ADD COLUMN IF NOT EXISTS referred_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        ADD COLUMN IF NOT EXISTS referral_credits INTEGER NOT NULL DEFAULT 0;
    `);

    await pool.query(`
      ALTER TABLE bookings
        ADD COLUMN IF NOT EXISTS referral_discount INTEGER NOT NULL DEFAULT 0;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS referrals (
        id SERIAL PRIMARY KEY,
        referrer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        referee_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        referral_code VARCHAR(16) NOT NULL,
        referrer_reward INTEGER NOT NULL DEFAULT 100,
        referee_reward INTEGER NOT NULL DEFAULT 75,
        status VARCHAR(24) NOT NULL DEFAULT 'credited',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_referrals_referrer_created
      ON referrals (referrer_id, created_at DESC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS driver_payouts (
        id SERIAL PRIMARY KEY,
        driver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        processed_by_admin_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
        trip_count INTEGER NOT NULL DEFAULT 0,
        gross_fare INTEGER NOT NULL DEFAULT 0,
        platform_fee INTEGER NOT NULL DEFAULT 0,
        driver_gross_earnings INTEGER NOT NULL DEFAULT 0,
        tax_deduction INTEGER NOT NULL DEFAULT 0,
        net_amount INTEGER NOT NULL DEFAULT 0,
        payout_method VARCHAR(32) NOT NULL DEFAULT 'bank_transfer',
        utr_reference VARCHAR(64),
        status VARCHAR(24) NOT NULL DEFAULT 'paid',
        notes TEXT,
        settled_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_driver_payouts_driver_created
      ON driver_payouts (driver_id, created_at DESC);
    `);

    await pool.query(`
      ALTER TABLE bookings
        ADD COLUMN IF NOT EXISTS payout_id INTEGER REFERENCES driver_payouts(id) ON DELETE SET NULL;
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_bookings_driver_payout
      ON bookings (driver_id, status, payout_id);
    `);

    await pool.query(`
      ALTER TABLE users
        ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash VARCHAR(128) NOT NULL,
        expires_at TIMESTAMP NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        used_at TIMESTAMP,
        issued_by VARCHAR(24) NOT NULL DEFAULT 'self',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_created
      ON password_reset_tokens (user_id, created_at DESC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_recovery_codes (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash VARCHAR(128) NOT NULL,
        used_at TIMESTAMP,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_user_recovery_codes_user
      ON user_recovery_codes (user_id, used_at);
    `);

    await pool.query(`
      ALTER TABLE bookings
        ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMP,
        ADD COLUMN IF NOT EXISTS stops JSONB DEFAULT '[]'::jsonb,
        ADD COLUMN IF NOT EXISTS share_token VARCHAR(64) UNIQUE,
        ADD COLUMN IF NOT EXISTS sos_active BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS sos_triggered_at TIMESTAMP;
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_bookings_share_token
      ON bookings (share_token);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS saved_addresses (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        label VARCHAR(60) NOT NULL,
        tag VARCHAR(24) NOT NULL DEFAULT 'other',
        address TEXT NOT NULL,
        latitude DOUBLE PRECISION NOT NULL,
        longitude DOUBLE PRECISION NOT NULL,
        pincode VARCHAR(12),
        contact_name VARCHAR(80),
        contact_phone VARCHAR(20),
        is_default BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW(),
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_saved_addresses_user
      ON saved_addresses (user_id, is_default DESC, updated_at DESC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS sos_alerts (
        id SERIAL PRIMARY KEY,
        booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
        triggered_by_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        triggered_by_role VARCHAR(24) NOT NULL,
        latitude DOUBLE PRECISION,
        longitude DOUBLE PRECISION,
        note TEXT,
        status VARCHAR(24) NOT NULL DEFAULT 'open',
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_sos_alerts_booking
      ON sos_alerts (booking_id, created_at DESC);
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS driver_shift_goals (
        driver_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        daily_target_inr INTEGER NOT NULL DEFAULT 1500,
        daily_trips_target INTEGER NOT NULL DEFAULT 5,
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    console.log('✅ Database schema verified (OTP, KYC, Payment, Push, Referrals, Payouts, Auth Hardening, Addresses, Multi-Stop, SOS, Analytics ready)');
  } catch (error) {
    console.warn('⚠️ Schema migration check warning:', error.message);
  }
};
