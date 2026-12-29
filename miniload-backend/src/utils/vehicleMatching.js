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
export const STOP_HANDLING_FEE = 40;
export const LOADING_HELP_FEE = 150;
export const NIGHT_SURGE_RATE = 0.15;

export const isNightSurgeWindowIst = (dateInput = new Date()) => {
  const dt = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(dt.getTime())) return false;
  // Convert UTC timestamp to IST (UTC+5:30)
  const istMinutes = (dt.getUTCHours() * 60 + dt.getUTCMinutes() + 330) % 1440;
  const istHour = Math.floor(istMinutes / 60);
  return istHour >= 22 || istHour < 6;
};

const haversineStraightKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

export const calculateStraightDistanceKm = (
  lat1Input,
  lng1Input,
  lat2Input,
  lng2Input
) => {
  const lat1 = Number(lat1Input);
  const lng1 = Number(lng1Input);
  const lat2 = Number(lat2Input);
  const lng2 = Number(lng2Input);

  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return null;
  }

  return haversineStraightKm(lat1, lng1, lat2, lng2);
};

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

  const straightKm = haversineStraightKm(lat1, lng1, lat2, lng2);
  const roadEstimateKm = Math.max(MIN_BILLABLE_KM, straightKm * URBAN_ROAD_FACTOR);

  return Number(roadEstimateKm.toFixed(1));
};

export const calculateMultiStopDistanceKm = (points) => {
  if (!Array.isArray(points) || points.length < 2) return null;

  let totalStraightKm = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const aLat = Number(points[i]?.lat);
    const aLng = Number(points[i]?.lng);
    const bLat = Number(points[i + 1]?.lat);
    const bLng = Number(points[i + 1]?.lng);

    if (
      !Number.isFinite(aLat) ||
      !Number.isFinite(aLng) ||
      !Number.isFinite(bLat) ||
      !Number.isFinite(bLng)
    ) {
      return null;
    }

    totalStraightKm += haversineStraightKm(aLat, aLng, bLat, bLng);
  }

  const roadEstimateKm = Math.max(MIN_BILLABLE_KM, totalStraightKm * URBAN_ROAD_FACTOR);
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
  distanceKm = null,
  stopCount = 0,
  options = {}
) => {
  const billableKm =
    Number.isFinite(Number(distanceKm)) && Number(distanceKm) > 0
      ? Number(distanceKm)
      : MIN_BILLABLE_KM;

  const validStops = Math.max(0, Math.min(3, Math.floor(Number(stopCount) || 0)));

  const baseFare = vehicle.baseFare;
  const distanceCharge = Math.round(billableKm * vehicle.perKmRate);
  const weightCharge = Math.round(weight * vehicle.perKgRate);
  const fragileCharge = isFragile ? FRAGILE_SURCHARGE : 0;
  const multiStopCharge = validStops * STOP_HANDLING_FEE;
  const loadingHelpFee = options?.loadingHelp ? LOADING_HELP_FEE : 0;
  const tollCharge = Math.max(0, Math.round(Number(options?.tollCharge) || 0));

  const subtotalBeforeSurge =
    baseFare + distanceCharge + weightCharge + fragileCharge + multiStopCharge;
  const applyNightSurge =
    options?.nightSurge !== undefined
      ? Boolean(options.nightSurge)
      : isNightSurgeWindowIst();
  const nightSurge = applyNightSurge
    ? Math.round(subtotalBeforeSurge * NIGHT_SURGE_RATE)
    : 0;

  const estimatedFare =
    subtotalBeforeSurge + loadingHelpFee + tollCharge + nightSurge;

  return {
    distanceKm: billableKm,
    baseFare,
    distanceCharge,
    weightCharge,
    fragileCharge,
    stopCount: validStops,
    multiStopCharge,
    loadingHelpFee,
    tollCharge,
    nightSurge,
    estimatedFare,
  };
};

export const calculateFare = (
  vehicle,
  weight,
  isFragile,
  distanceKm = null,
  stopCount = 0,
  options = {}
) => {
  return calculateFareBreakdown(vehicle, weight, isFragile, distanceKm, stopCount, options)
    .estimatedFare;
};

export const getVehicleOptionsWithFare = (
  weight,
  isFragile,
  distanceKm = null,
  stopCount = 0,
  options = {}
) => {
  const suitable = getSuitableVehicles(weight, isFragile);

  return suitable
    .map((v) => {
      const breakdown = calculateFareBreakdown(
        v,
        weight,
        isFragile,
        distanceKm,
        stopCount,
        options
      );
      return {
        ...v,
        distanceKm: breakdown.distanceKm,
        fareBreakdown: breakdown,
        estimatedFare: breakdown.estimatedFare,
      };
    })
    .sort((a, b) => a.estimatedFare - b.estimatedFare);
};