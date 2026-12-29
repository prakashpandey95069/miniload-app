import pool from '../config/db.js';

export const PLATFORM_FEE_RATE = 0.15; // 15% unified platform service fee
export const DRIVER_SHARE_RATE = 1 - PLATFORM_FEE_RATE; // 85% unified driver share
export const TDS_TAX_RATE = 0.01; // 1% TDS u/s 194-O on driver gross earnings

export const ALLOWED_PAYOUT_METHODS = ['bank_transfer', 'upi', 'imps', 'neft'];
export const ALLOWED_PAYOUT_STATUSES = ['processing', 'paid', 'on_hold', 'failed'];

export const calculatePayrollBreakdown = (grossFareInput, cashGrossFareInput = 0) => {
  const grossFare = Math.max(0, Math.round(Number(grossFareInput) || 0));
  const cashGrossFare = Math.min(grossFare, Math.max(0, Math.round(Number(cashGrossFareInput) || 0)));
  const onlineGrossFare = Math.max(0, grossFare - cashGrossFare);

  const platformFee = Math.round(grossFare * PLATFORM_FEE_RATE);
  const cashCommissionDeducted = Math.round(cashGrossFare * PLATFORM_FEE_RATE);
  const onlinePlatformFee = Math.max(0, platformFee - cashCommissionDeducted);
  const onlineDriverEarnings = Math.max(0, onlineGrossFare - onlinePlatformFee);
  const driverGrossEarnings = Math.max(0, grossFare - platformFee);
  const taxDeduction = Math.round(driverGrossEarnings * TDS_TAX_RATE);

  // Net settlement between platform and driver:
  // Positive => platform pays driver; Negative => driver owes commission collected in cash
  const rawNetSettlement = onlineDriverEarnings - cashCommissionDeducted - taxDeduction;
  const netAmount = Math.max(0, rawNetSettlement);
  const commissionDueFromDriver = rawNetSettlement < 0 ? Math.abs(rawNetSettlement) : 0;

  return {
    grossFare,
    onlineGrossFare,
    cashGrossFare,
    platformFee,
    cashCommissionDeducted,
    driverGrossEarnings,
    taxDeduction,
    netAmount,
    commissionDueFromDriver,
  };
};

export const getAdminPayoutsOverview = async () => {
  const [driversRes, deliveredTripsRes, payoutsRes] = await Promise.all([
    pool.query(`
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.is_verified,
        u.verification_status,
        u.created_at,
        k.vehicle_type,
        k.vehicle_number
      FROM users u
      LEFT JOIN driver_kyc_documents k ON k.driver_id = u.id
      WHERE u.role = 'driver'
      ORDER BY u.name ASC
    `),
    pool.query(`
      SELECT
        b.id,
        b.driver_id,
        b.estimated_fare,
        b.payment_status,
        b.payment_method,
        b.vehicle_type,
        b.pickup_address,
        b.drop_address,
        b.payout_id,
        b.created_at,
        c.name AS customer_name
      FROM bookings b
      JOIN users c ON b.customer_id = c.id
      WHERE b.status = 'delivered' AND b.driver_id IS NOT NULL
      ORDER BY b.created_at DESC
    `),
    pool.query(`
      SELECT
        p.id,
        p.driver_id,
        p.processed_by_admin_id,
        p.trip_count,
        p.gross_fare,
        p.online_gross_fare,
        p.cash_gross_fare,
        p.platform_fee,
        p.cash_commission_deducted,
        p.driver_gross_earnings,
        p.tax_deduction,
        p.net_amount,
        p.payout_method,
        p.utr_reference,
        p.status,
        p.notes,
        p.settled_at,
        p.created_at,
        p.updated_at,
        d.name AS driver_name,
        d.phone AS driver_phone,
        d.email AS driver_email,
        k.vehicle_number AS driver_vehicle_number,
        a.name AS processed_by_name
      FROM driver_payouts p
      JOIN users d ON p.driver_id = d.id
      LEFT JOIN driver_kyc_documents k ON k.driver_id = d.id
      LEFT JOIN users a ON p.processed_by_admin_id = a.id
      ORDER BY p.created_at DESC
    `),
  ]);

  const drivers = driversRes.rows || [];
  const deliveredTrips = deliveredTripsRes.rows || [];
  const payouts = payoutsRes.rows || [];

  const tripsByDriver = new Map();
  for (const trip of deliveredTrips) {
    const driverId = Number(trip.driver_id);
    if (!tripsByDriver.has(driverId)) {
      tripsByDriver.set(driverId, []);
    }
    tripsByDriver.get(driverId).push(trip);
  }

  const payoutsByDriver = new Map();
  for (const payout of payouts) {
    const driverId = Number(payout.driver_id);
    if (!payoutsByDriver.has(driverId)) {
      payoutsByDriver.set(driverId, []);
    }
    payoutsByDriver.get(driverId).push(payout);
  }

  const driverLedgers = drivers.map((driver) => {
    const driverId = Number(driver.id);
    const allTrips = tripsByDriver.get(driverId) || [];
    const unsettledTrips = allTrips.filter((t) => t.payout_id === null || t.payout_id === undefined);
    const driverPayoutList = payoutsByDriver.get(driverId) || [];

    const isPaidOnlineTrip = (t) =>
      (t.payment_method === 'online' || t.payment_method === 'upi') &&
      t.payment_status === 'paid';

    const totalGrossFare = allTrips.reduce((sum, t) => sum + (Number(t.estimated_fare) || 0), 0);
    const totalOnlineFare = allTrips
      .filter(isPaidOnlineTrip)
      .reduce((sum, t) => sum + (Number(t.estimated_fare) || 0), 0);
    const totalCashFare = Math.max(0, totalGrossFare - totalOnlineFare);
    const totalBreakdown = calculatePayrollBreakdown(totalGrossFare, totalCashFare);

    const pendingGrossFare = unsettledTrips.reduce(
      (sum, t) => sum + (Number(t.estimated_fare) || 0),
      0
    );
    const pendingOnlineFare = unsettledTrips
      .filter(isPaidOnlineTrip)
      .reduce((sum, t) => sum + (Number(t.estimated_fare) || 0), 0);
    const pendingCashFare = Math.max(0, pendingGrossFare - pendingOnlineFare);
    const pendingBreakdown = calculatePayrollBreakdown(pendingGrossFare, pendingCashFare);

    const settledNetTotal = driverPayoutList
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + (Number(p.net_amount) || 0), 0);
    const processingNetTotal = driverPayoutList
      .filter((p) => p.status === 'processing' || p.status === 'on_hold')
      .reduce((sum, p) => sum + (Number(p.net_amount) || 0), 0);
    const settledTaxTotal = driverPayoutList
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + (Number(p.tax_deduction) || 0), 0);

    const lastSettledPayout = driverPayoutList.find((p) => p.status === 'paid') || null;

    return {
      driver_id: driverId,
      name: driver.name,
      email: driver.email,
      phone: driver.phone,
      is_verified: Boolean(driver.is_verified),
      verification_status: driver.verification_status,
      vehicle_type: driver.vehicle_type || null,
      vehicle_number: driver.vehicle_number || null,
      total_delivered_trips: allTrips.length,
      unsettled_trip_count: unsettledTrips.length,
      total_gross_fare: totalBreakdown.grossFare,
      total_platform_fee: totalBreakdown.platformFee,
      total_driver_earnings: totalBreakdown.driverGrossEarnings,
      total_tax_deduction: totalBreakdown.taxDeduction,
      pending_gross_fare: pendingBreakdown.grossFare,
      pending_platform_fee: pendingBreakdown.platformFee,
      pending_driver_earnings: pendingBreakdown.driverGrossEarnings,
      pending_cash_commission_deducted: pendingBreakdown.cashCommissionDeducted,
      pending_tax_deduction: pendingBreakdown.taxDeduction,
      pending_net_payout: pendingBreakdown.netAmount,
      pending_commission_due_from_driver: pendingBreakdown.commissionDueFromDriver,
      pending_online_fare: pendingOnlineFare,
      pending_cash_fare: pendingCashFare,
      settled_net_total: settledNetTotal,
      processing_net_total: processingNetTotal,
      settled_tax_total: settledTaxTotal,
      last_settled_at: lastSettledPayout?.settled_at || lastSettledPayout?.created_at || null,
      unsettled_trips: unsettledTrips.slice(0, 20).map((t) => {
        const fareNum = Number(t.estimated_fare) || 0;
        const cashFare = isPaidOnlineTrip(t) ? 0 : fareNum;
        const tripCalc = calculatePayrollBreakdown(fareNum, cashFare);
        return {
          id: t.id,
          created_at: t.created_at,
          customer_name: t.customer_name,
          pickup_address: t.pickup_address,
          drop_address: t.drop_address,
          payment_status: t.payment_status,
          payment_method: t.payment_method,
          gross_fare: tripCalc.grossFare,
          platform_fee: tripCalc.platformFee,
          cash_commission_deducted: tripCalc.cashCommissionDeducted,
          driver_earnings: tripCalc.driverGrossEarnings,
          tax_deduction: tripCalc.taxDeduction,
          net_amount: tripCalc.netAmount,
          commission_due_from_driver: tripCalc.commissionDueFromDriver,
        };
      }),
    };
  });

  // Sort drivers with highest pending payout first, then commission due, then total earnings
  driverLedgers.sort((a, b) => {
    if (b.pending_net_payout !== a.pending_net_payout) {
      return b.pending_net_payout - a.pending_net_payout;
    }
    if (b.pending_commission_due_from_driver !== a.pending_commission_due_from_driver) {
      return b.pending_commission_due_from_driver - a.pending_commission_due_from_driver;
    }
    return b.total_driver_earnings - a.total_driver_earnings;
  });

  const summary = {
    platform_fee_rate_pct: Math.round(PLATFORM_FEE_RATE * 100),
    driver_share_rate_pct: Math.round(DRIVER_SHARE_RATE * 100),
    tds_tax_rate_pct: Number((TDS_TAX_RATE * 100).toFixed(2)),
    total_gross_fare: driverLedgers.reduce((s, d) => s + d.total_gross_fare, 0),
    total_platform_fee: driverLedgers.reduce((s, d) => s + d.total_platform_fee, 0),
    total_driver_earnings: driverLedgers.reduce((s, d) => s + d.total_driver_earnings, 0),
    pending_gross_fare: driverLedgers.reduce((s, d) => s + d.pending_gross_fare, 0),
    pending_net_settlements: driverLedgers.reduce((s, d) => s + d.pending_net_payout, 0),
    total_commission_due_from_drivers: driverLedgers.reduce(
      (s, d) => s + d.pending_commission_due_from_driver,
      0
    ),
    pending_tax_deductions: driverLedgers.reduce((s, d) => s + d.pending_tax_deduction, 0),
    pending_drivers_count: driverLedgers.filter(
      (d) => d.pending_net_payout > 0 || d.pending_commission_due_from_driver > 0
    ).length,
    unsettled_trips_count: driverLedgers.reduce((s, d) => s + d.unsettled_trip_count, 0),
    total_tax_deductions: driverLedgers.reduce((s, d) => s + d.total_tax_deduction, 0),
    settled_tax_deductions: payouts
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + (Number(p.tax_deduction) || 0), 0),
    total_disbursed_net: payouts
      .filter((p) => p.status === 'paid')
      .reduce((s, p) => s + (Number(p.net_amount) || 0), 0),
    processing_net_amount: payouts
      .filter((p) => p.status === 'processing')
      .reduce((s, p) => s + (Number(p.net_amount) || 0), 0),
    on_hold_net_amount: payouts
      .filter((p) => p.status === 'on_hold')
      .reduce((s, p) => s + (Number(p.net_amount) || 0), 0),
    paid_payouts_count: payouts.filter((p) => p.status === 'paid').length,
    processing_payouts_count: payouts.filter((p) => p.status === 'processing').length,
    on_hold_payouts_count: payouts.filter((p) => p.status === 'on_hold').length,
  };

  return {
    summary,
    drivers: driverLedgers,
    settlements: payouts,
  };
};

export const settleDriverPayout = async ({
  driverId,
  adminId,
  payoutMethod = 'bank_transfer',
  status = 'paid',
  utrReference = null,
  notes = null,
}) => {
  const safeDriverId = Number(driverId);
  const safeAdminId = Number(adminId) || null;
  const safeMethod = ALLOWED_PAYOUT_METHODS.includes(payoutMethod)
    ? payoutMethod
    : 'bank_transfer';
  const safeStatus = status === 'processing' || status === 'on_hold' ? status : 'paid';

  // Fetch unsettled delivered trips strictly from server database
  const unsettledRes = await pool.query(
    `SELECT id, estimated_fare, payment_method, payment_status
     FROM bookings
     WHERE driver_id = $1 AND status = 'delivered' AND payout_id IS NULL
     ORDER BY created_at ASC`,
    [safeDriverId]
  );

  const unsettledTrips = unsettledRes.rows || [];
  if (unsettledTrips.length === 0) {
    return null;
  }

  const bookingIds = unsettledTrips.map((t) => Number(t.id));
  const grossFare = unsettledTrips.reduce((sum, t) => sum + (Number(t.estimated_fare) || 0), 0);
  const onlineGrossFareInput = unsettledTrips
    .filter(
      (t) =>
        (t.payment_method === 'online' || t.payment_method === 'upi') &&
        t.payment_status === 'paid'
    )
    .reduce((sum, t) => sum + (Number(t.estimated_fare) || 0), 0);
  const cashGrossFareInput = Math.max(0, grossFare - onlineGrossFareInput);
  const breakdown = calculatePayrollBreakdown(grossFare, cashGrossFareInput);

  if (breakdown.netAmount <= 0 && breakdown.commissionDueFromDriver <= 0) {
    return null;
  }

  const generatedRef =
    utrReference && String(utrReference).trim()
      ? String(utrReference).trim().slice(0, 64)
      : safeStatus === 'paid'
      ? `MLPAY${Date.now().toString().slice(-8)}`
      : null;

  const insertRes = await pool.query(
    `INSERT INTO driver_payouts (
       driver_id,
       processed_by_admin_id,
       trip_count,
       gross_fare,
       online_gross_fare,
       cash_gross_fare,
       platform_fee,
       cash_commission_deducted,
       driver_gross_earnings,
       tax_deduction,
       net_amount,
       payout_method,
       utr_reference,
       status,
       notes,
       settled_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, CASE WHEN $14 = 'paid' THEN NOW() ELSE NULL END)
     RETURNING *`,
    [
      safeDriverId,
      safeAdminId,
      bookingIds.length,
      breakdown.grossFare,
      breakdown.onlineGrossFare,
      breakdown.cashGrossFare,
      breakdown.platformFee,
      breakdown.cashCommissionDeducted,
      breakdown.driverGrossEarnings,
      breakdown.taxDeduction,
      breakdown.netAmount,
      safeMethod,
      generatedRef,
      safeStatus,
      notes ? String(notes).trim().slice(0, 300) : null,
    ]
  );

  const payout = insertRes.rows[0];
  if (!payout) {
    return null;
  }

  // Link unsettled trips atomically to this payout so they cannot be double-settled
  const linkRes = await pool.query(
    `UPDATE bookings
     SET payout_id = $1
     WHERE id = ANY($2::int[]) AND driver_id = $3 AND status = 'delivered' AND payout_id IS NULL
     RETURNING id`,
    [payout.id, bookingIds, safeDriverId]
  );

  // If a concurrent settlement already claimed these bookings, clean up orphan payout
  if (!linkRes.rows || linkRes.rows.length === 0) {
    await pool.query(`DELETE FROM driver_payouts WHERE id = $1`, [payout.id]);
    return null;
  }

  return payout;
};

export const updateDriverPayoutStatus = async ({
  payoutId,
  status,
  utrReference = null,
  notes = null,
}) => {
  const safePayoutId = Number(payoutId);
  if (!ALLOWED_PAYOUT_STATUSES.includes(status)) {
    return null;
  }

  const cleanUtr =
    typeof utrReference === 'string' && utrReference.trim()
      ? utrReference.trim().slice(0, 64)
      : null;
  const cleanNotes =
    typeof notes === 'string' && notes.trim() ? notes.trim().slice(0, 300) : null;

  const currentRes = await pool.query(
    `SELECT id, status FROM driver_payouts WHERE id = $1`,
    [safePayoutId]
  );
  const current = currentRes.rows[0];
  if (!current) {
    return { notFound: true };
  }
  if (current.status === 'paid' || current.status === 'failed') {
    return { conflict: true, currentStatus: current.status };
  }

  const result = await pool.query(
    `UPDATE driver_payouts
     SET
       status = $1,
       utr_reference = COALESCE($2, utr_reference),
       notes = COALESCE($3, notes),
       settled_at = CASE WHEN $1 = 'paid' THEN COALESCE(settled_at, NOW()) ELSE settled_at END,
       updated_at = NOW()
     WHERE id = $4 AND status IN ('processing', 'on_hold')
     RETURNING *`,
    [status, cleanUtr, cleanNotes, safePayoutId]
  );

  const updated = result.rows[0];
  if (!updated) {
    return { conflict: true, currentStatus: current.status };
  }

  // If a payout fails, release its linked bookings so the driver's earnings return to Pending
  if (status === 'failed') {
    await pool.query(
      `UPDATE bookings
       SET payout_id = NULL
       WHERE payout_id = $1`,
      [safePayoutId]
    );
  }

  return { payout: updated };
};
