import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';

// --------------------------------------------------
// USERS (Customers, Drivers, Admins)
// --------------------------------------------------
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').unique(), // Optional Firebase Auth UID link
  name: varchar('name', { length: 120 }).notNull(),
  email: varchar('email', { length: 180 }).notNull().unique(),
  password: text('password').notNull(),
  role: varchar('role', { length: 24 }).notNull().default('customer'),
  phone: varchar('phone', { length: 32 }),
  isVerified: boolean('is_verified').notNull().default(false),
  verificationStatus: varchar('verification_status', { length: 24 })
    .notNull()
    .default('pending'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  locationUpdatedAt: timestamp('location_updated_at'),
  referralCode: varchar('referral_code', { length: 16 }).unique(),
  referredByUserId: integer('referred_by_user_id'),
  referralCredits: integer('referral_credits').notNull().default(0),
  // Real server-side ₹50 post-accept late cancellation penalty balance
  pendingPenaltyInr: integer('pending_penalty_inr').notNull().default(0),
  tokenVersion: integer('token_version').notNull().default(1),
  createdAt: timestamp('created_at').defaultNow(),
});

// --------------------------------------------------
// DRIVER PAYOUTS (Settled Online & Net Cash Commission Ledgers)
// --------------------------------------------------
export const driverPayouts = pgTable(
  'driver_payouts',
  {
    id: serial('id').primaryKey(),
    driverId: integer('driver_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    processedByAdminId: integer('processed_by_admin_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    tripCount: integer('trip_count').notNull().default(0),
    grossFare: integer('gross_fare').notNull().default(0),
    onlineGrossFare: integer('online_gross_fare').notNull().default(0),
    cashGrossFare: integer('cash_gross_fare').notNull().default(0),
    platformFee: integer('platform_fee').notNull().default(0),
    cashCommissionDeducted: integer('cash_commission_deducted').notNull().default(0),
    driverGrossEarnings: integer('driver_gross_earnings').notNull().default(0),
    taxDeduction: integer('tax_deduction').notNull().default(0),
    netAmount: integer('net_amount').notNull().default(0),
    payoutMethod: varchar('payout_method', { length: 32 })
      .notNull()
      .default('bank_transfer'),
    utrReference: varchar('utr_reference', { length: 64 }),
    status: varchar('status', { length: 24 }).notNull().default('paid'),
    notes: text('notes'),
    settledAt: timestamp('settled_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_driver_payouts_driver_created').on(table.driverId, table.createdAt),
  ]
);

// --------------------------------------------------
// BOOKINGS
// --------------------------------------------------
export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    customerId: integer('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    driverId: integer('driver_id').references(() => users.id, { onDelete: 'set null' }),
    pickupAddress: text('pickup_address').notNull(),
    dropAddress: text('drop_address').notNull(),
    pickupLat: doublePrecision('pickup_lat').notNull(),
    pickupLng: doublePrecision('pickup_lng').notNull(),
    dropLat: doublePrecision('drop_lat').notNull(),
    dropLng: doublePrecision('drop_lng').notNull(),
    goodsCategory: varchar('goods_category', { length: 80 }).notNull(),
    approxWeight: doublePrecision('approx_weight').notNull(),
    isFragile: boolean('is_fragile').notNull().default(false),
    vehicleType: varchar('vehicle_type', { length: 32 }).notNull(),
    estimatedFare: numeric('estimated_fare', { precision: 10, scale: 2 }).notNull(),
    referralDiscount: integer('referral_discount').notNull().default(0),
    lateCancelFee: integer('late_cancel_fee').notNull().default(0),
    penaltyAppliedInr: integer('penalty_applied_inr').notNull().default(0),
    pickupOtp: varchar('pickup_otp', { length: 6 }),
    deliveryOtp: varchar('delivery_otp', { length: 6 }),
    otpFailedAttempts: integer('otp_failed_attempts').notNull().default(0),
    status: varchar('status', { length: 24 }).notNull().default('pending'),
    cancelledByRole: varchar('cancelled_by_role', { length: 24 }),
    cancelReason: text('cancel_reason'),
    paymentStatus: varchar('payment_status', { length: 24 }).notNull().default('pending'),
    paymentMethod: varchar('payment_method', { length: 24 }),
    paymentOrderId: varchar('payment_order_id', { length: 120 }),
    paymentTransactionId: varchar('payment_transaction_id', { length: 120 }),
    paymentReference: varchar('payment_reference', { length: 120 }),
    refundId: varchar('refund_id', { length: 120 }),
    refundAmountInr: integer('refund_amount_inr').notNull().default(0),
    distanceSource: varchar('distance_source', { length: 32 }).default('estimated_road'),
    nightSurge: integer('night_surge').notNull().default(0),
    loadingHelpFee: integer('loading_help_fee').notNull().default(0),
    tollCharge: integer('toll_charge').notNull().default(0),
    pickupArrivedNotifiedAt: timestamp('pickup_arrived_notified_at'),
    paidAt: timestamp('paid_at'),
    payoutId: integer('payout_id').references(() => driverPayouts.id, {
      onDelete: 'set null',
    }),
    scheduledAt: timestamp('scheduled_at'),
    stops: jsonb('stops').default([]),
    shareToken: varchar('share_token', { length: 64 }).unique(),
    sosActive: boolean('sos_active').notNull().default(false),
    sosTriggeredAt: timestamp('sos_triggered_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('idx_bookings_customer_created').on(table.customerId, table.createdAt),
    index('idx_bookings_driver_status_payout').on(
      table.driverId,
      table.status,
      table.payoutId
    ),
    index('idx_bookings_status_vehicle').on(table.status, table.vehicleType),
    index('idx_bookings_share_token').on(table.shareToken),
  ]
);

// --------------------------------------------------
// RATINGS
// --------------------------------------------------
export const ratings = pgTable(
  'ratings',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .notNull()
      .unique()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    driverId: integer('driver_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('idx_ratings_driver_created').on(table.driverId, table.createdAt)]
);

// --------------------------------------------------
// DRIVER KYC DOCUMENTS (+ PAN / Bank / UPI Payout Details)
// --------------------------------------------------
export const driverKycDocuments = pgTable('driver_kyc_documents', {
  id: serial('id').primaryKey(),
  driverId: integer('driver_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  licenseNumber: varchar('license_number', { length: 64 }).notNull(),
  vehicleType: varchar('vehicle_type', { length: 32 }).notNull(),
  vehicleNumber: varchar('vehicle_number', { length: 32 }).notNull(),
  idProofType: varchar('id_proof_type', { length: 32 }).notNull(),
  idProofNumber: varchar('id_proof_number', { length: 64 }).notNull(),
  panNumber: varchar('pan_number', { length: 16 }),
  bankAccountNumber: varchar('bank_account_number', { length: 32 }),
  ifscCode: varchar('ifsc_code', { length: 16 }),
  upiPayoutId: varchar('upi_payout_id', { length: 100 }),
  licenseImageData: text('license_image_data'),
  rcImageData: text('rc_image_data'),
  reviewNotes: text('review_notes'),
  submittedAt: timestamp('submitted_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// --------------------------------------------------
// PERSISTENT TRIP CHAT MESSAGES
// --------------------------------------------------
export const tripChatMessages = pgTable(
  'trip_chat_messages',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    senderId: integer('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    senderRole: varchar('sender_role', { length: 24 }).notNull(),
    senderName: varchar('sender_name', { length: 120 }).notNull(),
    messageText: text('message_text').notNull(),
    redacted: boolean('redacted').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('idx_trip_chat_booking_created').on(table.bookingId, table.createdAt),
  ]
);

// --------------------------------------------------
// PUSH SUBSCRIPTIONS
// --------------------------------------------------
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    userAgent: varchar('user_agent', { length: 255 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [index('idx_push_subscriptions_user_id').on(table.userId)]
);

// --------------------------------------------------
// NOTIFICATIONS & PREFERENCES
// --------------------------------------------------
export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    bookingId: integer('booking_id').references(() => bookings.id, {
      onDelete: 'set null',
    }),
    eventType: varchar('event_type', { length: 64 }).notNull(),
    title: varchar('title', { length: 160 }).notNull(),
    body: text('body').notNull(),
    targetUrl: varchar('target_url', { length: 255 }).notNull().default('/'),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('idx_notifications_user_created').on(table.userId, table.createdAt),
  ]
);

export const notificationPreferences = pgTable('notification_preferences', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  driverAssigned: boolean('driver_assigned').notNull().default(true),
  driverArriving: boolean('driver_arriving').notNull().default(true),
  deliveryProgress: boolean('delivery_progress').notNull().default(true),
  cancellations: boolean('cancellations').notNull().default(true),
  payments: boolean('payments').notNull().default(true),
  nearbyLoads: boolean('nearby_loads').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// --------------------------------------------------
// REFERRALS
// --------------------------------------------------
export const referrals = pgTable(
  'referrals',
  {
    id: serial('id').primaryKey(),
    referrerId: integer('referrer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    refereeId: integer('referee_id')
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: 'cascade' }),
    referralCode: varchar('referral_code', { length: 16 }).notNull(),
    referrerReward: integer('referrer_reward').notNull().default(100),
    refereeReward: integer('referee_reward').notNull().default(75),
    status: varchar('status', { length: 24 }).notNull().default('credited'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('idx_referrals_referrer_created').on(table.referrerId, table.createdAt),
  ]
);

// --------------------------------------------------
// PASSWORD RESET TOKENS & RECOVERY CODES
// --------------------------------------------------
export const passwordResetTokens = pgTable(
  'password_reset_tokens',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: varchar('code_hash', { length: 128 }).notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    attempts: integer('attempts').notNull().default(0),
    usedAt: timestamp('used_at'),
    issuedBy: varchar('issued_by', { length: 24 }).notNull().default('self'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    index('idx_password_reset_tokens_user_created').on(table.userId, table.createdAt),
  ]
);

export const userRecoveryCodes = pgTable(
  'user_recovery_codes',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: varchar('code_hash', { length: 128 }).notNull(),
    usedAt: timestamp('used_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('idx_user_recovery_codes_user').on(table.userId, table.usedAt)]
);

// --------------------------------------------------
// SAVED ADDRESSES
// --------------------------------------------------
export const savedAddresses = pgTable(
  'saved_addresses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    label: varchar('label', { length: 60 }).notNull(),
    tag: varchar('tag', { length: 24 }).notNull().default('other'),
    address: text('address').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    pincode: varchar('pincode', { length: 12 }),
    contactName: varchar('contact_name', { length: 80 }),
    contactPhone: varchar('contact_phone', { length: 20 }),
    isDefault: boolean('is_default').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_saved_addresses_user').on(
      table.userId,
      table.isDefault,
      table.updatedAt
    ),
  ]
);

// --------------------------------------------------
// SOS ALERTS
// --------------------------------------------------
export const sosAlerts = pgTable(
  'sos_alerts',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    triggeredByUserId: integer('triggered_by_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    triggeredByRole: varchar('triggered_by_role', { length: 24 }).notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    note: text('note'),
    status: varchar('status', { length: 24 }).notNull().default('open'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [index('idx_sos_alerts_booking').on(table.bookingId, table.createdAt)]
);

// --------------------------------------------------
// DRIVER SHIFT GOALS
// --------------------------------------------------
export const driverShiftGoals = pgTable('driver_shift_goals', {
  driverId: integer('driver_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  dailyTargetInr: integer('daily_target_inr').notNull().default(1500),
  dailyTripsTarget: integer('daily_trips_target').notNull().default(5),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// --------------------------------------------------
// SUPPORT & DISPUTE TICKETS (Damage Claims, Payment Issues, Complaints)
// --------------------------------------------------
export const supportTickets = pgTable(
  'support_tickets',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id').references(() => bookings.id, {
      onDelete: 'set null',
    }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    userRole: varchar('user_role', { length: 24 }).notNull(),
    category: varchar('category', { length: 32 }).notNull().default('general'),
    subject: varchar('subject', { length: 160 }).notNull(),
    description: text('description').notNull(),
    status: varchar('status', { length: 24 }).notNull().default('open'),
    resolutionNote: text('resolution_note'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_support_tickets_user_created').on(table.userId, table.createdAt),
    index('idx_support_tickets_status_created').on(table.status, table.createdAt),
  ]
);

// --------------------------------------------------
// LONG-ROUTE RETURN TRUCKS (Empty Backhaul Availability)
// --------------------------------------------------
export const returnTrucks = pgTable(
  'return_trucks',
  {
    id: serial('id').primaryKey(),
    ownerUserId: integer('owner_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ownerName: varchar('owner_name', { length: 120 }).notNull(),
    vehicleType: varchar('vehicle_type', { length: 32 }).notNull(),
    truckNumber: varchar('truck_number', { length: 32 }).notNull(),
    capacityTons: doublePrecision('capacity_tons').notNull(),
    originCity: varchar('origin_city', { length: 80 }).notNull(),
    destinationCity: varchar('destination_city', { length: 80 }).notNull(),
    availableFrom: timestamp('available_from').notNull(),
    standardMarketRate: integer('standard_market_rate').notNull(),
    currentAskRate: integer('current_ask_rate').notNull(),
    minExpectedRate: integer('min_expected_rate').notNull(),
    isUrgentEmpty: boolean('is_urgent_empty').notNull().default(false),
    notes: text('notes'),
    status: varchar('status', { length: 24 }).notNull().default('open'),
    acceptedOfferId: integer('accepted_offer_id'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_return_trucks_route_status').on(
      table.originCity,
      table.destinationCity,
      table.status
    ),
    index('idx_return_trucks_owner_created').on(table.ownerUserId, table.createdAt),
  ]
);

// --------------------------------------------------
// RETURN LOAD OFFERS (Reverse Bidding & Discount Negotiation)
// --------------------------------------------------
export const returnLoadOffers = pgTable(
  'return_load_offers',
  {
    id: serial('id').primaryKey(),
    returnTruckId: integer('return_truck_id')
      .notNull()
      .references(() => returnTrucks.id, { onDelete: 'cascade' }),
    shipperUserId: integer('shipper_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    companyName: varchar('company_name', { length: 120 }).notNull(),
    goodsDescription: varchar('goods_description', { length: 200 }).notNull(),
    weightTons: doublePrecision('weight_tons').notNull(),
    offeredRate: integer('offered_rate').notNull(),
    counterRate: integer('counter_rate'),
    message: text('message'),
    status: varchar('status', { length: 24 }).notNull().default('pending'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (table) => [
    index('idx_return_load_offers_truck_status').on(table.returnTruckId, table.status),
    index('idx_return_load_offers_shipper_created').on(
      table.shipperUserId,
      table.createdAt
    ),
  ]
);
