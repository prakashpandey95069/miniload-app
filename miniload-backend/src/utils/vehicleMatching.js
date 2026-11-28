const VEHICLES = [
  {
    type: 'e_rickshaw',
    name: 'E-Rickshaw Loader',
    maxWeight: 300,
    baseFare: 100,
    perKmRate: 18,
    perKgRate: 0.4,
    supportsFragile: false,
  },
  {
    type: 'tata_ace',
    name: 'Tata Ace (Chota Hathi)',
    maxWeight: 750,
    baseFare: 200,
    perKmRate: 25,
    perKgRate: 0.3,
    supportsFragile: true,
  },
  {
    type: 'pickup_8ft',
    name: 'Pickup 8ft Truck',
    maxWeight: 1200,
    baseFare: 350,
    perKmRate: 32,
    perKgRate: 0.25,
    supportsFragile: true,
  },
];

const URBAN_ROAD_FACTOR = 1.25;
const MIN_BILLABLE_KM = 1;
const FRAGILE_SURCHARGE = 50;

export const calculateDistanceKm = (
  pickupLat,
  pickupLng,
  dropLat,
  dropLng
) => {
  const lat1 = Number(pickupLat);
  const lng1 = Number(pickupLng);
  const lat2 = Number(dropLat);
  const lng2 = Number(dropLng);

  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return null;
  }

  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) ** 2;

  const straightKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadEstimateKm = Math.max(MIN_BILLABLE_KM, straightKm * URBAN_ROAD_FACTOR);

  return Number(roadEstimateKm.toFixed(1));
};

export const getSuitableVehicles = (weight, isFragile) => {
  return VEHICLES.filter((v) => {
    const weightOk = weight <= v.maxWeight;
    const fragileOk = !isFragile || v.supportsFragile;
    return weightOk && fragileOk;
  });
};

export const calculateFareBreakdown = (
  vehicle,
  weight,
  isFragile,
  distanceKm = null
) => {
  const billableKm =
    Number.isFinite(Number(distanceKm)) && Number(distanceKm) > 0
      ? Number(distanceKm)
      : MIN_BILLABLE_KM;

  const baseFare = vehicle.baseFare;
  const distanceCharge = Math.round(billableKm * vehicle.perKmRate);
  const weightCharge = Math.round(weight * vehicle.perKgRate);
  const fragileCharge = isFragile ? FRAGILE_SURCHARGE : 0;
  const estimatedFare = baseFare + distanceCharge + weightCharge + fragileCharge;

  return {
    distanceKm: billableKm,
    baseFare,
    distanceCharge,
    weightCharge,
    fragileCharge,
    estimatedFare,
  };
};

export const calculateFare = (vehicle, weight, isFragile, distanceKm = null) => {
  return calculateFareBreakdown(vehicle, weight, isFragile, distanceKm)
    .estimatedFare;
};

export const getVehicleOptionsWithFare = (
  weight,
  isFragile,
  distanceKm = null
) => {
  const suitable = getSuitableVehicles(weight, isFragile);

  return suitable
    .map((v) => {
      const breakdown = calculateFareBreakdown(v, weight, isFragile, distanceKm);
      return {
        ...v,
        distanceKm: breakdown.distanceKm,
        fareBreakdown: breakdown,
        estimatedFare: breakdown.estimatedFare,
      };
    })
    .sort((a, b) => a.estimatedFare - b.estimatedFare);
};