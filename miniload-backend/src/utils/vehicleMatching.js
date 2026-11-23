const VEHICLES = [
  {
    type: 'e_rickshaw',
    name: 'E-Rickshaw Loader',
    maxWeight: 300,
    baseFare: 150,
    perKgRate: 2,
    supportsFragile: false,
  },
  {
    type: 'tata_ace',
    name: 'Tata Ace (Chota Hathi)',
    maxWeight: 750,
    baseFare: 250,
    perKgRate: 1.5,
    supportsFragile: true,
  },
  {
    type: 'pickup_8ft',
    name: 'Pickup 8ft Truck',
    maxWeight: 1200,
    baseFare: 400,
    perKgRate: 1.2,
    supportsFragile: true,
  },
];

// Goods ke hisaab se suitable vehicles filter karta hai
export const getSuitableVehicles = (weight, isFragile) => {
  return VEHICLES.filter((v) => {
    const weightOk = weight <= v.maxWeight;
    const fragileOk = !isFragile || v.supportsFragile;
    return weightOk && fragileOk;
  });
};

// Fare calculate karta hai ek specific vehicle ke liye
export const calculateFare = (vehicle, weight, isFragile) => {
  let fare = vehicle.baseFare + weight * vehicle.perKgRate;

  if (isFragile) {
    fare += 50; // fragile handling surcharge
  }

  return Math.round(fare);
};

// Ek saath suitable vehicles + unka fare, sorted by cheapest first
export const getVehicleOptionsWithFare = (weight, isFragile) => {
  const suitable = getSuitableVehicles(weight, isFragile);

  return suitable
    .map((v) => ({
      ...v,
      estimatedFare: calculateFare(v, weight, isFragile),
    }))
    .sort((a, b) => a.estimatedFare - b.estimatedFare);
};