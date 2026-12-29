import {
  getPlatformStats,
  getRecentBookings,
  getPendingDrivers,
  getAllDrivers,
  getAllCustomers,
  approveDriver,
  rejectDriver,
} from '../models/adminModel.js';
import {
  ALLOWED_PAYOUT_METHODS,
  ALLOWED_PAYOUT_STATUSES,
  getAdminPayoutsOverview,
  settleDriverPayout,
  updateDriverPayoutStatus,
} from '../models/payoutModel.js';
import { assignDriverToBooking } from '../models/bookingModel.js';
import { findUserById } from '../models/userModel.js';
import { saveDriverKycReviewNote } from '../models/kycModel.js';
import { dispatchNotification } from '../services/notificationService.js';

export const getStats = async (req, res) => {
  try {
    const stats = await getPlatformStats();
    res.status(200).json({ stats });
  } catch (error) {
    console.error('Get Stats Error:', error);
    res.status(500).json({ message: 'Server error fetching stats' });
  }
};

export const getBookings = async (req, res) => {
  try {
    const limit = Number(req.query?.limit) || 100;
    const bookings = await getRecentBookings(limit);
    res.status(200).json({ bookings });
  } catch (error) {
    console.error('Get Admin Bookings Error:', error);
    res.status(500).json({ message: 'Server error fetching bookings' });
  }
};

export const getPendingDriversList = async (req, res) => {
  try {
    const drivers = await getPendingDrivers();
    res.status(200).json({ drivers });
  } catch (error) {
    console.error('Get Pending Drivers Error:', error);
    res.status(500).json({ message: 'Server error fetching pending drivers' });
  }
};

export const getAllDriversList = async (req, res) => {
  try {
    const drivers = await getAllDrivers();
    res.status(200).json({ drivers });
  } catch (error) {
    console.error('Get All Drivers Error:', error);
    res.status(500).json({ message: 'Server error fetching drivers directory' });
  }
};

export const getAllCustomersList = async (req, res) => {
  try {
    const customers = await getAllCustomers();
    res.status(200).json({ customers });
  } catch (error) {
    console.error('Get All Customers Error:', error);
    res.status(500).json({ message: 'Server error fetching customers directory' });
  }
};

export const approveDriverHandler = async (req, res) => {
  try {
    const driver = await approveDriver(req.params.id);
    if (!driver) return res.status(404).json({ message: 'Driver not found or already verified' });
    await saveDriverKycReviewNote(req.params.id, null);

    const io = req.app.get('io');
    void dispatchNotification({
      io,
      userId: driver.id,
      eventType: 'driver_assigned',
      title: 'Driver account verified',
      body: 'Your KYC documents were approved. You can now go online and accept MiniLoad trips.',
      targetUrl: '/dashboard/driver',
    });

    res.status(200).json({ message: 'Driver approved', driver });
  } catch (error) {
    console.error('Approve Driver Error:', error);
    res.status(500).json({ message: 'Server error approving driver' });
  }
};

export const rejectDriverHandler = async (req, res) => {
  try {
    const { reviewNotes } = req.body || {};
    const sanitizedNote =
      typeof reviewNotes === 'string' && reviewNotes.trim()
        ? reviewNotes.trim().slice(0, 300)
        : 'Verification declined by admin. Please verify your documents and resubmit.';

    const driver = await rejectDriver(req.params.id);
    if (!driver) return res.status(404).json({ message: 'Driver not found' });
    await saveDriverKycReviewNote(req.params.id, sanitizedNote);
    res.status(200).json({ message: 'Driver application rejected', driver });
  } catch (error) {
    console.error('Reject Driver Error:', error);
    res.status(500).json({ message: 'Server error rejecting driver' });
  }
};

export const assignDriverByAdminHandler = async (req, res) => {
  const bookingId = req.params.id;
  const driverId = Number(req.body?.driverId);

  if (!Number.isInteger(driverId) || driverId <= 0) {
    return res.status(400).json({ message: 'A valid verified driverId is required' });
  }

  try {
    const driver = await findUserById(driverId);
    if (!driver || driver.role !== 'driver' || !driver.is_verified) {
      return res.status(400).json({
        message: 'Selected user is not a verified driver partner',
      });
    }

    const booking = await assignDriverToBooking(bookingId, driverId);
    if (!booking) {
      return res.status(409).json({
        message:
          'Booking is no longer pending or the selected driver already has an active trip.',
      });
    }

    const maskedPhone = driver.phone
      ? `••••••${String(driver.phone).replace(/\D/g, '').slice(-2)}`
      : null;

    const io = req.app.get('io');
    if (io) {
      io.to('drivers').emit('booking-taken', { bookingId: booking.id });
      io.to(`user-${booking.customer_id}`).emit('booking-accepted', {
        ...booking,
        driver: {
          id: driver.id,
          name: driver.name,
          phone: null,
          masked_phone: maskedPhone,
          contact_unlocked: false,
          latitude: driver.latitude ?? null,
          longitude: driver.longitude ?? null,
        },
      });
      io.to('admins').emit('booking-accepted', {
        ...booking,
        driver: {
          id: driver.id,
          name: driver.name,
          phone: driver.phone,
          masked_phone: maskedPhone,
          contact_unlocked: true,
          latitude: driver.latitude ?? null,
          longitude: driver.longitude ?? null,
        },
      });
    }

    void dispatchNotification({
      io,
      userId: booking.customer_id,
      bookingId: booking.id,
      eventType: 'driver_assigned',
      title: `Driver assigned to Booking #${booking.id}`,
      body: `${driver.name} has been dispatched for your ${booking.vehicle_type} booking.`,
      targetUrl: `/tracking/${booking.id}`,
    });

    void dispatchNotification({
      io,
      userId: driver.id,
      bookingId: booking.id,
      eventType: 'new_booking_nearby',
      title: `Trip #${booking.id} assigned by Dispatch`,
      body: `Pickup: ${booking.pickup_address} → ${booking.drop_address}`,
      targetUrl: '/dashboard/driver',
    });

    return res.status(200).json({
      message: `Assigned ${driver.name} to booking #${booking.id}`,
      booking,
    });
  } catch (error) {
    console.error('Admin Assign Driver Error:', error);
    return res.status(500).json({ message: 'Server error assigning driver' });
  }
};

export const getPayoutsOverviewHandler = async (req, res) => {
  try {
    const data = await getAdminPayoutsOverview();
    return res.status(200).json(data);
  } catch (error) {
    console.error('Get Admin Payouts Error:', error);
    return res.status(500).json({ message: 'Server error fetching driver payouts' });
  }
};

export const settleDriverPayoutHandler = async (req, res) => {
  const driverId = Number(req.body?.driverId);
  const payoutMethod = String(req.body?.payoutMethod || 'bank_transfer').trim().toLowerCase();
  const status = String(req.body?.status || 'paid').trim().toLowerCase();
  const utrReference = typeof req.body?.utrReference === 'string' ? req.body.utrReference.trim() : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

  if (!Number.isInteger(driverId) || driverId <= 0) {
    return res.status(400).json({ message: 'A valid driverId is required.' });
  }

  if (!ALLOWED_PAYOUT_METHODS.includes(payoutMethod)) {
    return res.status(400).json({ message: 'Unsupported payout method.' });
  }

  if (!['paid', 'processing', 'on_hold'].includes(status)) {
    return res.status(400).json({ message: 'Invalid initial settlement status.' });
  }

  try {
    const driver = await findUserById(driverId);
    if (!driver || driver.role !== 'driver') {
      return res.status(404).json({ message: 'Driver partner not found.' });
    }

    const payout = await settleDriverPayout({
      driverId,
      adminId: req.user?.id,
      payoutMethod,
      status,
      utrReference: utrReference || null,
      notes: notes || null,
    });

    if (!payout) {
      return res.status(409).json({
        message: 'No unsettled delivered trips are available for this driver.',
      });
    }

    if (payout.status === 'paid') {
      const io = req.app.get('io');
      void dispatchNotification({
        io,
        userId: driver.id,
        eventType: 'payment_confirmed',
        title: `Payout of ₹${Number(payout.net_amount).toLocaleString('en-IN')} settled`,
        body: `Your settlement for ${payout.trip_count} trip(s) after 1% TDS (₹${payout.tax_deduction}) has been disbursed${payout.utr_reference ? ` (Ref: ${payout.utr_reference})` : ''}.`,
        targetUrl: '/dashboard/driver',
      });
    }

    return res.status(201).json({
      message:
        payout.status === 'paid'
          ? `Settled ₹${Number(payout.net_amount).toLocaleString('en-IN')} for ${driver.name}.`
          : `Queued payout of ₹${Number(payout.net_amount).toLocaleString('en-IN')} for ${driver.name} (${payout.status.replace('_', ' ')}).`,
      payout,
    });
  } catch (error) {
    console.error('Settle Driver Payout Error:', error);
    return res.status(500).json({ message: 'Server error processing driver payout.' });
  }
};

export const settleBatchPayoutsHandler = async (req, res) => {
  const rawIds = Array.isArray(req.body?.driverIds) ? req.body.driverIds : [];
  const driverIds = Array.from(
    new Set(rawIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))
  ).slice(0, 100);

  const payoutMethod = String(req.body?.payoutMethod || 'bank_transfer').trim().toLowerCase();
  const status = String(req.body?.status || 'paid').trim().toLowerCase();
  const batchReference =
    typeof req.body?.batchReference === 'string' ? req.body.batchReference.trim().slice(0, 48) : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : '';

  if (driverIds.length === 0) {
    return res.status(400).json({ message: 'Select at least one driver with pending earnings.' });
  }

  if (!ALLOWED_PAYOUT_METHODS.includes(payoutMethod)) {
    return res.status(400).json({ message: 'Unsupported payout method.' });
  }

  if (!['paid', 'processing', 'on_hold'].includes(status)) {
    return res.status(400).json({ message: 'Invalid batch settlement status.' });
  }

  try {
    const settled = [];
    const skipped = [];
    const io = req.app.get('io');

    for (const driverId of driverIds) {
      const driver = await findUserById(driverId);
      if (!driver || driver.role !== 'driver') {
        skipped.push({ driverId, reason: 'Driver not found' });
        continue;
      }

      const ref = batchReference ? `${batchReference}-D${driverId}` : null;
      const payout = await settleDriverPayout({
        driverId,
        adminId: req.user?.id,
        payoutMethod,
        status,
        utrReference: ref,
        notes: notes || null,
      });

      if (!payout) {
        skipped.push({ driverId, name: driver.name, reason: 'No pending trips' });
        continue;
      }

      settled.push(payout);

      if (payout.status === 'paid') {
        void dispatchNotification({
          io,
          userId: driver.id,
          eventType: 'payment_confirmed',
          title: `Payout of ₹${Number(payout.net_amount).toLocaleString('en-IN')} settled`,
          body: `Your batch payroll for ${payout.trip_count} trip(s) after 1% TDS (₹${payout.tax_deduction}) has been disbursed.`,
          targetUrl: '/dashboard/driver',
        });
      }
    }

    if (settled.length === 0) {
      return res.status(409).json({
        message: 'None of the selected drivers had unsettled delivered trips.',
        settled,
        skipped,
      });
    }

    const totalNet = settled.reduce((s, p) => s + (Number(p.net_amount) || 0), 0);
    return res.status(201).json({
      message: `Processed ${settled.length} driver payout${settled.length === 1 ? '' : 's'} totalling ₹${totalNet.toLocaleString('en-IN')}.`,
      settled,
      skipped,
    });
  } catch (error) {
    console.error('Batch Settle Payouts Error:', error);
    return res.status(500).json({ message: 'Server error processing batch payroll.' });
  }
};

export const updatePayoutStatusHandler = async (req, res) => {
  const payoutId = Number(req.params.id);
  const status = String(req.body?.status || '').trim().toLowerCase();
  const utrReference = typeof req.body?.utrReference === 'string' ? req.body.utrReference.trim() : '';
  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';

  if (!Number.isInteger(payoutId) || payoutId <= 0) {
    return res.status(400).json({ message: 'Valid payout ID is required.' });
  }

  if (!ALLOWED_PAYOUT_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid payout status.' });
  }

  try {
    const result = await updateDriverPayoutStatus({
      payoutId,
      status,
      utrReference: utrReference || null,
      notes: notes || null,
    });

    if (!result || result.notFound) {
      return res.status(404).json({ message: 'Payout record not found.' });
    }

    if (result.conflict || !result.payout) {
      return res.status(409).json({
        message: `Payout #${payoutId} is already ${result.currentStatus} and cannot be modified.`,
      });
    }

    const updated = result.payout;

    if (updated.status === 'paid') {
      const io = req.app.get('io');
      void dispatchNotification({
        io,
        userId: updated.driver_id,
        eventType: 'payment_confirmed',
        title: `Payout of ₹${Number(updated.net_amount).toLocaleString('en-IN')} settled`,
        body: `Your queued payout #${updated.id} has been disbursed${updated.utr_reference ? ` (Ref: ${updated.utr_reference})` : ''}.`,
        targetUrl: '/dashboard/driver',
      });
    }

    return res.status(200).json({
      message:
        updated.status === 'failed'
          ? `Payout #${updated.id} marked failed. Linked trips returned to Pending Settlement.`
          : `Payout #${updated.id} updated to ${updated.status.replace('_', ' ')}.`,
      payout: updated,
    });
  } catch (error) {
    console.error('Update Payout Status Error:', error);
    return res.status(500).json({ message: 'Server error updating payout status.' });
  }
};