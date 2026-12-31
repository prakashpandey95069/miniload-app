import {
  HEAVY_VEHICLE_TYPES,
  HEAVY_VEHICLE_META,
  listOpenReturnTrucks,
  getReturnTruckStats,
  createReturnTruckListing,
  getReturnTruckById,
  closeReturnTruckListing,
  createReturnLoadOffer,
  getOfferWithTruckById,
  getMyReturnTruckListings,
  getMySentReturnOffers,
  acceptReturnOfferAtomic,
  updateOfferDecision,
} from '../models/returnLoadModel.js';
import { dispatchNotification } from '../services/notificationService.js';

const TRUCK_NUMBER_REGEX = /^[A-Z0-9\-\s]{5,20}$/;

const sanitizeCity = (val) =>
  String(val || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 80);

const sanitizePublicTruck = (row) => {
  const market = Math.max(0, Number(row.standard_market_rate) || 0);
  const ask = Math.max(0, Number(row.current_ask_rate) || 0);
  const savings = Math.max(0, market - ask);
  const discountPct = market > 0 ? Math.round((savings / market) * 100) : 0;

  return {
    id: row.id,
    owner_user_id: row.owner_user_id,
    owner_name: row.owner_name,
    owner_verified: Boolean(row.owner_verified),
    vehicle_type: row.vehicle_type,
    vehicle_label: HEAVY_VEHICLE_META[row.vehicle_type]?.label || row.vehicle_type,
    truck_number: row.truck_number,
    capacity_tons: Number(row.capacity_tons),
    origin_city: row.origin_city,
    destination_city: row.destination_city,
    available_from: row.available_from,
    standard_market_rate: market,
    current_ask_rate: ask,
    savings_inr: savings,
    discount_pct: discountPct,
    is_urgent_empty: Boolean(row.is_urgent_empty),
    notes: row.notes || '',
    status: row.status,
    active_offers_count: Number(row.active_offers_count || 0),
    created_at: row.created_at,
  };
};

export const browseReturnTrucks = async (req, res) => {
  try {
    const origin = String(req.query.origin || '');
    const destination = String(req.query.destination || '');
    const vehicleType = String(req.query.vehicleType || '');
    const urgentOnly = req.query.urgent === 'true';

    const [rows, stats] = await Promise.all([
      listOpenReturnTrucks({ origin, destination, vehicleType, urgentOnly }),
      getReturnTruckStats(),
    ]);

    return res.status(200).json({
      trucks: rows.map(sanitizePublicTruck),
      stats: {
        openTrucks: Number(stats.open_trucks || 0),
        urgentTrucks: Number(stats.urgent_trucks || 0),
        avgDiscountPct: Number(stats.avg_discount_pct || 0),
        totalSavedInr: Number(stats.total_saved_inr || 0),
      },
      vehicleTypes: HEAVY_VEHICLE_META,
    });
  } catch (error) {
    console.error('Browse Return Trucks Error:', error);
    return res.status(500).json({
      message: 'Could not load return trucks right now.',
    });
  }
};

export const createReturnTruck = async (req, res) => {
  const {
    vehicleType,
    truckNumber,
    capacityTons,
    originCity,
    destinationCity,
    availableFrom,
    standardMarketRate,
    currentAskRate,
    minExpectedRate,
    isUrgentEmpty,
    notes,
  } = req.body || {};

  if (!HEAVY_VEHICLE_TYPES.includes(vehicleType)) {
    return res.status(400).json({
      message: 'Please choose a valid long-route truck or trailer type.',
    });
  }

  const cleanTruckNo = String(truckNumber || '').trim().toUpperCase();
  if (!TRUCK_NUMBER_REGEX.test(cleanTruckNo)) {
    return res.status(400).json({
      message: 'Enter a valid truck registration number (e.g., UP53 AB 1234).',
    });
  }

  const cleanOrigin = sanitizeCity(originCity);
  const cleanDest = sanitizeCity(destinationCity);
  if (cleanOrigin.length < 2 || cleanDest.length < 2) {
    return res.status(400).json({
      message: 'Enter both starting city (empty location) and return destination city.',
    });
  }
  if (cleanOrigin.toLowerCase() === cleanDest.toLowerCase()) {
    return res.status(400).json({
      message: 'Origin and destination cities must be different.',
    });
  }

  const cap = Number(capacityTons);
  if (!Number.isFinite(cap) || cap <= 0 || cap > 60) {
    return res.status(400).json({
      message: 'Capacity must be between 0.5 and 60 tonnes.',
    });
  }

  const market = Math.round(Number(standardMarketRate));
  const ask = Math.round(Number(currentAskRate));
  const minRate = Math.round(Number(minExpectedRate ?? currentAskRate));

  if (!Number.isFinite(market) || market < 1000 || market > 2000000) {
    return res.status(400).json({
      message: 'Enter a realistic standard market rate in INR.',
    });
  }
  if (!Number.isFinite(ask) || ask < 500 || ask > market * 1.2) {
    return res.status(400).json({
      message: 'Return ask rate must be valid and lower than or close to market rate.',
    });
  }
  if (!Number.isFinite(minRate) || minRate < 500 || minRate > ask) {
    return res.status(400).json({
      message: 'Minimum acceptable rate cannot exceed your return ask rate.',
    });
  }

  const availDate = availableFrom ? new Date(availableFrom) : new Date();
  if (Number.isNaN(availDate.getTime())) {
    return res.status(400).json({
      message: 'Please provide a valid available date.',
    });
  }

  try {
    const created = await createReturnTruckListing({
      ownerUserId: req.user.id,
      ownerName: String(req.user.name || 'Truck Partner').slice(0, 120),
      vehicleType,
      truckNumber: cleanTruckNo,
      capacityTons: Number(cap.toFixed(1)),
      originCity: cleanOrigin,
      destinationCity: cleanDest,
      availableFrom: availDate.toISOString(),
      standardMarketRate: market,
      currentAskRate: ask,
      minExpectedRate: minRate,
      isUrgentEmpty: Boolean(isUrgentEmpty),
      notes: notes ? String(notes).trim().slice(0, 400) : null,
    });

    const io = req.app.get('io');
    if (io) {
      io.emit('return-truck:posted', sanitizePublicTruck(created));
    }

    return res.status(201).json({
      message: 'Empty return truck posted! Transport companies can now send offers.',
      truck: sanitizePublicTruck(created),
    });
  } catch (error) {
    console.error('Create Return Truck Error:', error);
    return res.status(500).json({
      message: 'Server error posting your return truck.',
    });
  }
};

export const closeReturnTruck = async (req, res) => {
  const truckId = Number(req.params.id);
  if (!Number.isInteger(truckId) || truckId <= 0) {
    return res.status(400).json({ message: 'Invalid truck listing ID.' });
  }

  try {
    const closed = await closeReturnTruckListing(
      truckId,
      req.user.id,
      req.user.role === 'admin'
    );
    if (!closed) {
      return res.status(404).json({
        message: 'Open listing not found or you are not the owner.',
      });
    }

    return res.status(200).json({
      message: 'Return truck listing closed.',
      truck: sanitizePublicTruck(closed),
    });
  } catch (error) {
    console.error('Close Return Truck Error:', error);
    return res.status(500).json({ message: 'Server error closing listing.' });
  }
};

export const submitReturnLoadOffer = async (req, res) => {
  const truckId = Number(req.params.id);
  if (!Number.isInteger(truckId) || truckId <= 0) {
    return res.status(400).json({ message: 'Invalid truck listing ID.' });
  }

  const { companyName, goodsDescription, weightTons, offeredRate, message } = req.body || {};

  const cleanCompany = String(companyName || req.user.name || '').trim().slice(0, 120);
  const cleanGoods = String(goodsDescription || '').trim().slice(0, 200);
  const weight = Number(weightTons);
  const rate = Math.round(Number(offeredRate));

  if (cleanCompany.length < 2) {
    return res.status(400).json({ message: 'Company or sender name is required.' });
  }
  if (cleanGoods.length < 2) {
    return res.status(400).json({ message: 'Please describe the cargo / goods.' });
  }
  if (!Number.isFinite(weight) || weight <= 0) {
    return res.status(400).json({ message: 'Enter valid cargo weight in tonnes.' });
  }
  if (!Number.isFinite(rate) || rate < 500 || rate > 2000000) {
    return res.status(400).json({ message: 'Enter a valid offer amount in INR.' });
  }

  try {
    const truck = await getReturnTruckById(truckId);
    if (!truck || truck.status !== 'open') {
      return res.status(404).json({
        message: 'This return truck is no longer available.',
      });
    }

    if (Number(truck.owner_user_id) === Number(req.user.id)) {
      return res.status(400).json({
        message: 'You cannot place a bid on your own truck listing.',
      });
    }

    if (weight > Number(truck.capacity_tons)) {
      return res.status(400).json({
        message: `Cargo weight (${weight} MT) exceeds truck capacity (${truck.capacity_tons} MT).`,
      });
    }

    const offer = await createReturnLoadOffer({
      returnTruckId: truckId,
      shipperUserId: req.user.id,
      companyName: cleanCompany,
      goodsDescription: cleanGoods,
      weightTons: Number(weight.toFixed(1)),
      offeredRate: rate,
      message: message ? String(message).trim().slice(0, 300) : null,
    });

    const io = req.app.get('io');
    if (io) {
      io.to(`user-${truck.owner_user_id}`).emit('return-offer:updated', {
        truckId,
        offerId: offer.id,
      });
    }

    const marketSaving = Math.max(0, Number(truck.standard_market_rate) - rate);
    void dispatchNotification({
      io,
      userId: truck.owner_user_id,
      bookingId: null,
      eventType: 'return_offer_received',
      title: `Return Load Offer — ₹${rate.toLocaleString('en-IN')} (${truck.origin_city} → ${truck.destination_city})`,
      body: `${cleanCompany} offered ₹${rate.toLocaleString('en-IN')} for ${weight} MT (${cleanGoods}).${
        marketSaving > 0 ? ` Market rate: ₹${Number(truck.standard_market_rate).toLocaleString('en-IN')}.` : ''
      }`,
      targetUrl: '/return-loads?tab=my',
      skipPreferenceCheck: true,
    });

    return res.status(201).json({
      message: 'Your discounted return-load offer has been sent to the truck owner!',
      offer,
    });
  } catch (error) {
    console.error('Submit Return Offer Error:', error);
    return res.status(500).json({
      message: 'Server error submitting your offer.',
    });
  }
};

export const getMyReturnActivity = async (req, res) => {
  try {
    const [myTrucks, myOffers] = await Promise.all([
      getMyReturnTruckListings(req.user.id),
      getMySentReturnOffers(req.user.id),
    ]);

    return res.status(200).json({
      myTrucks: myTrucks.map((t) => ({
        ...t,
        vehicle_label: HEAVY_VEHICLE_META[t.vehicle_type]?.label || t.vehicle_type,
      })),
      myOffers: myOffers.map((o) => ({
        ...o,
        vehicle_label: HEAVY_VEHICLE_META[o.vehicle_type]?.label || o.vehicle_type,
        savings_inr: Math.max(
          0,
          Number(o.standard_market_rate || 0) - Number(o.counter_rate || o.offered_rate || 0)
        ),
      })),
    });
  } catch (error) {
    console.error('Get My Return Activity Error:', error);
    return res.status(500).json({
      message: 'Server error fetching your return-load activity.',
    });
  }
};

export const respondToReturnOffer = async (req, res) => {
  const offerId = Number(req.params.offerId);
  if (!Number.isInteger(offerId) || offerId <= 0) {
    return res.status(400).json({ message: 'Invalid offer ID.' });
  }

  const { action, counterRate } = req.body || {};
  const allowedActions = ['accept', 'reject', 'counter', 'accept_counter', 'withdraw'];
  if (!allowedActions.includes(action)) {
    return res.status(400).json({
      message: 'Invalid offer action.',
    });
  }

  try {
    const existing = await getOfferWithTruckById(offerId);
    if (!existing) {
      return res.status(404).json({ message: 'Offer not found.' });
    }

    const isOwner = Number(existing.owner_user_id) === Number(req.user.id);
    const isShipper = Number(existing.shipper_user_id) === Number(req.user.id);
    const isAdmin = req.user.role === 'admin';

    const io = req.app.get('io');

    if (action === 'accept' || action === 'reject' || action === 'counter') {
      if (!isOwner && !isAdmin) {
        return res.status(403).json({ message: 'Only the truck owner can respond to this offer.' });
      }
      if (!['pending', 'countered'].includes(existing.status)) {
        return res.status(409).json({ message: 'This offer is already finalized.' });
      }

      if (action === 'accept') {
        const agreedRate = Number(existing.offered_rate);
        const result = await acceptReturnOfferAtomic(offerId, agreedRate);
        if (!result) {
          return res.status(409).json({ message: 'Truck listing is already booked or closed.' });
        }

        if (io) {
          io.to(`user-${existing.shipper_user_id}`).emit('return-offer:updated', { offerId, status: 'accepted' });
        }

        void dispatchNotification({
          io,
          userId: existing.shipper_user_id,
          bookingId: null,
          eventType: 'return_offer_accepted',
          title: `Deal Confirmed! ₹${agreedRate.toLocaleString('en-IN')} (${existing.origin_city} → ${existing.destination_city})`,
          body: `${existing.owner_name} accepted your offer for truck ${existing.truck_number}. Direct contact number is now unlocked in Return Loads.`,
          targetUrl: '/return-loads?tab=my',
          skipPreferenceCheck: true,
        });

        return res.status(200).json({
          message: `Offer accepted at ₹${agreedRate.toLocaleString('en-IN')}! Shipper contact unlocked.`,
          offer: result.offer,
          truck: result.truck,
        });
      }

      if (action === 'reject') {
        const updated = await updateOfferDecision(offerId, { status: 'rejected' });
        if (io) {
          io.to(`user-${existing.shipper_user_id}`).emit('return-offer:updated', { offerId, status: 'rejected' });
        }
        return res.status(200).json({ message: 'Offer declined.', offer: updated });
      }

      const cleanCounter = Math.round(Number(counterRate));
      if (!Number.isFinite(cleanCounter) || cleanCounter < 500 || cleanCounter > 2000000) {
        return res.status(400).json({ message: 'Enter a valid counter rate in INR.' });
      }
      const updated = await updateOfferDecision(offerId, {
        status: 'countered',
        counterRate: cleanCounter,
      });

      if (io) {
        io.to(`user-${existing.shipper_user_id}`).emit('return-offer:updated', { offerId, status: 'countered' });
      }

      void dispatchNotification({
        io,
        userId: existing.shipper_user_id,
        bookingId: null,
        eventType: 'return_offer_countered',
        title: `Counter Offer — ₹${cleanCounter.toLocaleString('en-IN')} (${existing.origin_city} → ${existing.destination_city})`,
        body: `${existing.owner_name} countered your ₹${Number(existing.offered_rate).toLocaleString('en-IN')} offer. Review and confirm to lock the truck.`,
        targetUrl: '/return-loads?tab=my',
        skipPreferenceCheck: true,
      });

      return res.status(200).json({
        message: `Counter offer of ₹${cleanCounter.toLocaleString('en-IN')} sent to shipper.`,
        offer: updated,
      });
    }

    // Shipper actions
    if (!isShipper && !isAdmin) {
      return res.status(403).json({ message: 'Only the shipper can update this offer.' });
    }

    if (action === 'withdraw') {
      if (!['pending', 'countered'].includes(existing.status)) {
        return res.status(409).json({ message: 'Cannot withdraw a finalized offer.' });
      }
      const updated = await updateOfferDecision(offerId, { status: 'withdrawn' });
      return res.status(200).json({ message: 'Offer withdrawn.', offer: updated });
    }

    // accept_counter
    if (existing.status !== 'countered' || !existing.counter_rate) {
      return res.status(409).json({ message: 'No active counter offer to accept.' });
    }

    const agreedRate = Number(existing.counter_rate);
    const result = await acceptReturnOfferAtomic(offerId, agreedRate);
    if (!result) {
      return res.status(409).json({ message: 'This truck is no longer available.' });
    }

    if (io) {
      io.to(`user-${existing.owner_user_id}`).emit('return-offer:updated', { offerId, status: 'accepted' });
    }

    void dispatchNotification({
      io,
      userId: existing.owner_user_id,
      bookingId: null,
      eventType: 'return_offer_accepted',
      title: `Return Load Confirmed — ₹${agreedRate.toLocaleString('en-IN')}`,
      body: `${existing.company_name} accepted your counter rate for ${existing.origin_city} → ${existing.destination_city}. Direct contact unlocked.`,
      targetUrl: '/return-loads?tab=my',
      skipPreferenceCheck: true,
    });

    return res.status(200).json({
      message: `Deal locked at ₹${agreedRate.toLocaleString('en-IN')}! Truck owner contact unlocked.`,
      offer: result.offer,
      truck: result.truck,
    });
  } catch (error) {
    console.error('Respond Return Offer Error:', error);
    return res.status(500).json({ message: 'Server error updating offer.' });
  }
};
