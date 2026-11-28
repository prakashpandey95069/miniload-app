import pool from '../config/db.js';

export const upsertPushSubscription = async ({
  userId,
  endpoint,
  p256dh,
  auth,
  userAgent = null,
}) => {
  const result = await pool.query(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (endpoint)
     DO UPDATE SET
       user_id = EXCLUDED.user_id,
       p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth,
       user_agent = EXCLUDED.user_agent,
       updated_at = NOW()
     RETURNING id, user_id, endpoint, created_at, updated_at`,
    [userId, endpoint, p256dh, auth, userAgent]
  );

  return result.rows[0];
};

export const getPushSubscriptionsByUser = async (userId) => {
  const result = await pool.query(
    `SELECT id, user_id, endpoint, p256dh, auth, user_agent, created_at
     FROM push_subscriptions
     WHERE user_id = $1`,
    [userId]
  );

  return result.rows;
};

export const deletePushSubscriptionByEndpoint = async (endpoint, userId = null) => {
  if (userId !== null && userId !== undefined) {
    const result = await pool.query(
      `DELETE FROM push_subscriptions
       WHERE endpoint = $1 AND user_id = $2
       RETURNING id`,
      [endpoint, userId]
    );
    return result.rows[0] || null;
  }

  const result = await pool.query(
    `DELETE FROM push_subscriptions
     WHERE endpoint = $1
     RETURNING id`,
    [endpoint]
  );
  return result.rows[0] || null;
};

export const createNotification = async ({
  userId,
  bookingId = null,
  eventType,
  title,
  body,
  targetUrl = '/',
}) => {
  const result = await pool.query(
    `INSERT INTO notifications (user_id, booking_id, event_type, title, body, target_url)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, user_id, booking_id, event_type, title, body, target_url, is_read, created_at`,
    [userId, bookingId, eventType, title, body, targetUrl]
  );

  return result.rows[0];
};

export const getNotificationsByUser = async (userId, limit = 30) => {
  const safeLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);
  const result = await pool.query(
    `SELECT id, user_id, booking_id, event_type, title, body, target_url, is_read, created_at
     FROM notifications
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2`,
    [userId, safeLimit]
  );

  return result.rows;
};

export const markNotificationRead = async (notificationId, userId) => {
  const result = await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE id = $1 AND user_id = $2
     RETURNING id, user_id, booking_id, event_type, title, body, target_url, is_read, created_at`,
    [notificationId, userId]
  );

  return result.rows[0] || null;
};

export const markAllNotificationsRead = async (userId) => {
  await pool.query(
    `UPDATE notifications
     SET is_read = true
     WHERE user_id = $1 AND is_read = false`,
    [userId]
  );
};

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  driver_assigned: true,
  driver_arriving: true,
  delivery_progress: true,
  cancellations: true,
  payments: true,
  nearby_loads: true,
};

export const ALLOWED_PREFERENCE_KEYS = Object.keys(DEFAULT_NOTIFICATION_PREFERENCES);

export const getNotificationPreferences = async (userId) => {
  const result = await pool.query(
    `SELECT user_id, driver_assigned, driver_arriving, delivery_progress, cancellations, payments, nearby_loads, updated_at
     FROM notification_preferences
     WHERE user_id = $1`,
    [userId]
  );

  const row = result.rows[0];
  if (!row) {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  }

  return {
    driver_assigned: Boolean(row.driver_assigned),
    driver_arriving: Boolean(row.driver_arriving),
    delivery_progress: Boolean(row.delivery_progress),
    cancellations: Boolean(row.cancellations),
    payments: Boolean(row.payments),
    nearby_loads: Boolean(row.nearby_loads),
  };
};

export const upsertNotificationPreferences = async (userId, updates) => {
  const current = await getNotificationPreferences(userId);
  const merged = { ...current };

  for (const key of ALLOWED_PREFERENCE_KEYS) {
    if (typeof updates[key] === 'boolean') {
      merged[key] = updates[key];
    }
  }

  const result = await pool.query(
    `INSERT INTO notification_preferences
       (user_id, driver_assigned, driver_arriving, delivery_progress, cancellations, payments, nearby_loads, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
     ON CONFLICT (user_id)
     DO UPDATE SET
       driver_assigned = EXCLUDED.driver_assigned,
       driver_arriving = EXCLUDED.driver_arriving,
       delivery_progress = EXCLUDED.delivery_progress,
       cancellations = EXCLUDED.cancellations,
       payments = EXCLUDED.payments,
       nearby_loads = EXCLUDED.nearby_loads,
       updated_at = NOW()
     RETURNING user_id, driver_assigned, driver_arriving, delivery_progress, cancellations, payments, nearby_loads, updated_at`,
    [
      userId,
      merged.driver_assigned,
      merged.driver_arriving,
      merged.delivery_progress,
      merged.cancellations,
      merged.payments,
      merged.nearby_loads,
    ]
  );

  const row = result.rows[0];
  return {
    driver_assigned: Boolean(row?.driver_assigned ?? merged.driver_assigned),
    driver_arriving: Boolean(row?.driver_arriving ?? merged.driver_arriving),
    delivery_progress: Boolean(row?.delivery_progress ?? merged.delivery_progress),
    cancellations: Boolean(row?.cancellations ?? merged.cancellations),
    payments: Boolean(row?.payments ?? merged.payments),
    nearby_loads: Boolean(row?.nearby_loads ?? merged.nearby_loads),
  };
};

