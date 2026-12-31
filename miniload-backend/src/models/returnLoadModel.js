import pool from '../config/db.js';

export const HEAVY_VEHICLE_TYPES = [
  'canter_14ft',
  'truck_20ft',
  'container_32ft',
  'open_10_wheeler',
  'trailer_40ft',
];

export const HEAVY_VEHICLE_META = {
  canter_14ft: { label: '14ft Canter Truck', maxTons: 4 },
  truck_20ft: { label: '20ft–22ft Closed Truck', maxTons: 10 },
  container_32ft: { label: '32ft Container (SXL/MXL)', maxTons: 18 },
  open_10_wheeler: { label: '10–12 Wheeler Open Truck', maxTons: 25 },
  trailer_40ft: { label: '40ft Flatbed / Semi Trailer', maxTons: 35 },
};

export const listOpenReturnTrucks = async ({
  origin = '',
  destination = '',
  vehicleType = '',
  urgentOnly = false,
  limit = 40,
} = {}) => {
  const params = [];
  const clauses = [`rt.status = 'open'`];

  if (origin && origin.trim()) {
    params.push(`%${origin.trim()}%`);
    clauses.push(`LOWER(rt.origin_city) LIKE LOWER($${params.length})`);
  }

  if (destination && destination.trim()) {
    params.push(`%${destination.trim()}%`);
    clauses.push(`LOWER(rt.destination_city) LIKE LOWER($${params.length})`);
  }

  if (vehicleType && HEAVY_VEHICLE_TYPES.includes(vehicleType)) {
    params.push(vehicleType);
    clauses.push(`rt.vehicle_type = $${params.length}`);
  }

  if (urgentOnly) {
    clauses.push(`rt.is_urgent_empty = true`);
  }

  params.push(Math.min(Math.max(Number(limit) || 40, 1), 100));

  const result = await pool.query(
    `
    SELECT
      rt.id,
      rt.owner_user_id,
      rt.owner_name,
      rt.vehicle_type,
      rt.truck_number,
      rt.capacity_tons,
      rt.origin_city,
      rt.destination_city,
      rt.available_from,
      rt.standard_market_rate,
      rt.current_ask_rate,
      rt.is_urgent_empty,
      rt.notes,
      rt.status,
      rt.created_at,
      rt.updated_at,
      u.is_verified AS owner_verified,
      (
        SELECT COUNT(*)::int
        FROM return_load_offers rlo
        WHERE rlo.return_truck_id = rt.id
          AND rlo.status IN ('pending', 'countered')
      ) AS active_offers_count
    FROM return_trucks rt
    LEFT JOIN users u ON u.id = rt.owner_user_id
    WHERE ${clauses.join(' AND ')}
    ORDER BY rt.is_urgent_empty DESC, rt.available_from ASC, rt.created_at DESC
    LIMIT $${params.length}
    `,
    params
  );

  return result.rows;
};

export const getReturnTruckStats = async () => {
  const result = await pool.query(`
    SELECT
      COUNT(*) FILTER (WHERE status = 'open')::int AS open_trucks,
      COUNT(*) FILTER (WHERE status = 'open' AND is_urgent_empty = true)::int AS urgent_trucks,
      COALESCE(
        ROUND(
          AVG(
            CASE
              WHEN status = 'open' AND standard_market_rate > 0
              THEN GREATEST(0, ((standard_market_rate - current_ask_rate)::numeric / standard_market_rate::numeric) * 100)
              ELSE NULL
            END
          )
        ),
        0
      )::int AS avg_discount_pct,
      COALESCE(
        SUM(
          CASE
            WHEN status = 'booked'
            THEN GREATEST(0, standard_market_rate - current_ask_rate)
            ELSE 0
          END
        ),
        0
      )::int AS total_saved_inr
    FROM return_trucks
  `);

  return result.rows[0] || {
    open_trucks: 0,
    urgent_trucks: 0,
    avg_discount_pct: 0,
    total_saved_inr: 0,
  };
};

export const createReturnTruckListing = async ({
  ownerUserId,
  ownerName,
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
}) => {
  const result = await pool.query(
    `
    INSERT INTO return_trucks (
      owner_user_id,
      owner_name,
      vehicle_type,
      truck_number,
      capacity_tons,
      origin_city,
      destination_city,
      available_from,
      standard_market_rate,
      current_ask_rate,
      min_expected_rate,
      is_urgent_empty,
      notes,
      status
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'open')
    RETURNING *
    `,
    [
      ownerUserId,
      ownerName,
      vehicleType,
      truckNumber,
      capacityTons,
      originCity,
      destinationCity,
      availableFrom,
      standardMarketRate,
      currentAskRate,
      minExpectedRate,
      Boolean(isUrgentEmpty),
      notes || null,
    ]
  );

  return result.rows[0];
};

export const getReturnTruckById = async (id) => {
  const result = await pool.query(
    `
    SELECT rt.*, u.phone AS owner_phone, u.is_verified AS owner_verified
    FROM return_trucks rt
    LEFT JOIN users u ON u.id = rt.owner_user_id
    WHERE rt.id = $1
    `,
    [id]
  );
  return result.rows[0] || null;
};

export const closeReturnTruckListing = async (id, ownerUserId, isAdmin = false) => {
  const params = isAdmin ? [id] : [id, ownerUserId];
  const ownerClause = isAdmin ? '' : 'AND owner_user_id = $2';
  const result = await pool.query(
    `
    UPDATE return_trucks
    SET status = 'closed', updated_at = NOW()
    WHERE id = $1 ${ownerClause} AND status = 'open'
    RETURNING *
    `,
    params
  );
  return result.rows[0] || null;
};

export const createReturnLoadOffer = async ({
  returnTruckId,
  shipperUserId,
  companyName,
  goodsDescription,
  weightTons,
  offeredRate,
  message,
}) => {
  const result = await pool.query(
    `
    INSERT INTO return_load_offers (
      return_truck_id,
      shipper_user_id,
      company_name,
      goods_description,
      weight_tons,
      offered_rate,
      message,
      status
    )
    VALUES ($1,$2,$3,$4,$5,$6,$7,'pending')
    RETURNING *
    `,
    [
      returnTruckId,
      shipperUserId,
      companyName,
      goodsDescription,
      weightTons,
      offeredRate,
      message || null,
    ]
  );

  return result.rows[0];
};

export const getOfferWithTruckById = async (offerId) => {
  const result = await pool.query(
    `
    SELECT
      rlo.*,
      rt.owner_user_id,
      rt.owner_name,
      rt.vehicle_type,
      rt.truck_number,
      rt.capacity_tons,
      rt.origin_city,
      rt.destination_city,
      rt.standard_market_rate,
      rt.current_ask_rate,
      rt.min_expected_rate,
      rt.status AS truck_status,
      owner.phone AS owner_phone,
      shipper.name AS shipper_name,
      shipper.phone AS shipper_phone
    FROM return_load_offers rlo
    JOIN return_trucks rt ON rt.id = rlo.return_truck_id
    LEFT JOIN users owner ON owner.id = rt.owner_user_id
    LEFT JOIN users shipper ON shipper.id = rlo.shipper_user_id
    WHERE rlo.id = $1
    `,
    [offerId]
  );
  return result.rows[0] || null;
};

export const getMyReturnTruckListings = async (userId) => {
  const trucksRes = await pool.query(
    `
    SELECT rt.*
    FROM return_trucks rt
    WHERE rt.owner_user_id = $1
    ORDER BY rt.created_at DESC
    `,
    [userId]
  );

  const trucks = trucksRes.rows;
  if (!trucks.length) return [];

  const truckIds = trucks.map((t) => t.id);
  const offersRes = await pool.query(
    `
    SELECT
      rlo.*,
      u.name AS shipper_name,
      u.phone AS shipper_phone
    FROM return_load_offers rlo
    LEFT JOIN users u ON u.id = rlo.shipper_user_id
    WHERE rlo.return_truck_id = ANY($1::int[])
    ORDER BY rlo.created_at DESC
    `,
    [truckIds]
  );

  const offersByTruck = new Map();
  for (const offer of offersRes.rows) {
    const list = offersByTruck.get(offer.return_truck_id) || [];
    list.push({
      ...offer,
      shipper_phone: offer.status === 'accepted' ? offer.shipper_phone : null,
    });
    offersByTruck.set(offer.return_truck_id, list);
  }

  return trucks.map((t) => ({
    ...t,
    offers: offersByTruck.get(t.id) || [],
  }));
};

export const getMySentReturnOffers = async (userId) => {
  const result = await pool.query(
    `
    SELECT
      rlo.*,
      rt.owner_user_id,
      rt.owner_name,
      rt.vehicle_type,
      rt.truck_number,
      rt.capacity_tons,
      rt.origin_city,
      rt.destination_city,
      rt.available_from,
      rt.standard_market_rate,
      rt.current_ask_rate,
      rt.is_urgent_empty,
      rt.status AS truck_status,
      owner.phone AS owner_phone
    FROM return_load_offers rlo
    JOIN return_trucks rt ON rt.id = rlo.return_truck_id
    LEFT JOIN users owner ON owner.id = rt.owner_user_id
    WHERE rlo.shipper_user_id = $1
    ORDER BY rlo.created_at DESC
    `,
    [userId]
  );

  return result.rows.map((row) => ({
    ...row,
    owner_phone: row.status === 'accepted' ? row.owner_phone : null,
  }));
};

export const acceptReturnOfferAtomic = async (offerId, agreedRate) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const offerRes = await client.query(
      `
      SELECT rlo.*, rt.owner_user_id, rt.status AS truck_status
      FROM return_load_offers rlo
      JOIN return_trucks rt ON rt.id = rlo.return_truck_id
      WHERE rlo.id = $1
      FOR UPDATE
      `,
      [offerId]
    );
    const offer = offerRes.rows[0];
    if (!offer || offer.truck_status !== 'open') {
      await client.query('ROLLBACK');
      return null;
    }

    const updatedOfferRes = await client.query(
      `
      UPDATE return_load_offers
      SET status = 'accepted', offered_rate = $2, updated_at = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [offerId, agreedRate]
    );

    await client.query(
      `
      UPDATE return_load_offers
      SET status = 'rejected', updated_at = NOW()
      WHERE return_truck_id = $1 AND id <> $2 AND status IN ('pending', 'countered')
      `,
      [offer.return_truck_id, offerId]
    );

    const updatedTruckRes = await client.query(
      `
      UPDATE return_trucks
      SET status = 'booked', accepted_offer_id = $2, current_ask_rate = $3, updated_at = NOW()
      WHERE id = $1
      RETURNING *
      `,
      [offer.return_truck_id, offerId, agreedRate]
    );

    await client.query('COMMIT');
    return {
      offer: updatedOfferRes.rows[0],
      truck: updatedTruckRes.rows[0],
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

export const updateOfferDecision = async (offerId, { status, counterRate = null }) => {
  const result = await pool.query(
    `
    UPDATE return_load_offers
    SET status = $2, counter_rate = $3, updated_at = NOW()
    WHERE id = $1
    RETURNING *
    `,
    [offerId, status, counterRate]
  );
  return result.rows[0] || null;
};
