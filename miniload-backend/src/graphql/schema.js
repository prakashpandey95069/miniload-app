import {
  buildSchema,
  graphql,
  parse,
  validate,
} from 'graphql';
import pool from '../config/db.js';
import {
  getVehicleOptionsWithFare,
  calculateDistanceKm,
} from '../utils/vehicleMatching.js';
import { findNearbyDriversByGeohash } from '../system/geoGridIndex.js';
import { getLoadBalancerSnapshot } from '../system/loadBalancer.js';
import { getRateLimitMetrics } from '../middlewares/securityMiddleware.js';
import { geocodingBreaker, sandboxBreaker } from '../system/resilience.js';
import { batchLoadUsersByIds } from '../system/dbOptimizer.js';

export const GRAPHQL_SDL = `
  type VehicleOption {
    type: String!
    name: String!
    maxWeight: Int!
    baseFare: Int!
    perKmRate: Float!
    perKgRate: Float!
    supportsFragile: Boolean!
    distanceKm: Float!
    estimatedFare: Int!
  }

  type FareEstimate {
    distanceKm: Float!
    weightKg: Float!
    isFragile: Boolean!
    stopCount: Int!
    recommendedVehicle: String
    options: [VehicleOption!]!
  }

  type NearbyDriver {
    id: String!
    callsign: String!
    city: String!
    vehicleType: String!
    geohash: String!
    distanceKm: Float!
    status: String!
  }

  type GeohashSearchResult {
    centerGeohash: String!
    cellsScanned: [String!]!
    cellResolution: String!
    candidatesEvaluated: Int!
    totalFleetIndexed: Int!
    lookupDurationMs: Float!
    matches: [NearbyDriver!]!
  }

  type UserSummary {
    id: Int!
    name: String!
    role: String!
  }

  type BookingRecord {
    id: Int!
    vehicleType: String
    status: String!
    estimatedFare: Int!
    distanceKm: Float
    pickupAddress: String
    dropAddress: String
    createdAt: String
    customer: UserSummary
    driver: UserSummary
  }

  type UpstreamNode {
    id: String!
    zone: String!
    weight: Int!
    healthy: Boolean!
    activeConnections: Int!
    totalHandled: Int!
  }

  type SystemHealthSnapshot {
    status: String!
    uptimeSec: Int!
    loadBalancerAlgorithm: String!
    healthyNodes: Int!
    totalNodes: Int!
    rateLimitTotal: Int!
    rateLimitBlocked: Int!
    geocodingCircuitState: String!
    sandboxCircuitState: String!
    nodes: [UpstreamNode!]!
  }

  type Query {
    vehicles(weight: Float = 250, isFragile: Boolean = false, distanceKm: Float = 8, stopCount: Int = 0): [VehicleOption!]!
    estimateFare(
      pickupLat: Float!
      pickupLng: Float!
      dropLat: Float!
      dropLng: Float!
      weight: Float = 300
      isFragile: Boolean = false
      stopCount: Int = 0
    ): FareEstimate!
    nearbyDrivers(lat: Float!, lng: Float!, precision: Int = 4, radiusKm: Float = 25): GeohashSearchResult!
    systemHealth: SystemHealthSnapshot!
    myBookings(limit: Int = 10): [BookingRecord!]!
  }
`;

export const schema = buildSchema(GRAPHQL_SDL);

/**
 * Guard against deeply nested malicious GraphQL queries (max depth = 5)
 */
const measureSelectionDepth = (selectionSet, depth = 0) => {
  if (!selectionSet || !selectionSet.selections) return depth;
  let maxDepth = depth;
  for (const sel of selectionSet.selections) {
    if (sel.selectionSet) {
      const childDepth = measureSelectionDepth(sel.selectionSet, depth + 1);
      if (childDepth > maxDepth) maxDepth = childDepth;
    }
  }
  return maxDepth;
};

const getMaxQueryDepth = (documentAST) => {
  let max = 0;
  for (const def of documentAST.definitions) {
    if (def.kind === 'OperationDefinition' && def.selectionSet) {
      const d = measureSelectionDepth(def.selectionSet, 1);
      if (d > max) max = d;
    }
  }
  return max;
};

export const executeMiniLoadGraphQL = async ({ query, variables = {}, operationName, user = null }) => {
  if (typeof query !== 'string' || !query.trim()) {
    return { errors: [{ message: 'GraphQL query string is required.' }] };
  }
  if (query.length > 8000) {
    return { errors: [{ message: 'GraphQL query exceeds maximum allowed size (8KB).' }] };
  }

  let ast;
  try {
    ast = parse(query);
  } catch (err) {
    return { errors: [{ message: `Syntax error: ${err.message}` }] };
  }

  const depth = getMaxQueryDepth(ast);
  if (depth > 5) {
    return { errors: [{ message: `Query depth ${depth} exceeds security limit of 5.` }] };
  }

  const validationErrors = validate(schema, ast);
  if (validationErrors.length > 0) {
    return { errors: validationErrors.map((e) => ({ message: e.message })) };
  }

  const rootValue = {
    vehicles: ({ weight = 250, isFragile = false, distanceKm = 8, stopCount = 0 }) => {
      const safeWeight = Math.max(1, Math.min(1200, Number(weight) || 250));
      const safeDist = Math.max(1, Math.min(1500, Number(distanceKm) || 8));
      const safeStops = Math.max(0, Math.min(3, Math.floor(Number(stopCount) || 0)));
      return getVehicleOptionsWithFare(safeWeight, Boolean(isFragile), safeDist, safeStops);
    },

    estimateFare: ({
      pickupLat,
      pickupLng,
      dropLat,
      dropLng,
      weight = 300,
      isFragile = false,
      stopCount = 0,
    }) => {
      const dist = calculateDistanceKm(pickupLat, pickupLng, dropLat, dropLng);
      if (dist === null) {
        throw new Error('Invalid pickup or drop coordinates.');
      }
      const safeWeight = Math.max(1, Math.min(1200, Number(weight) || 300));
      const safeStops = Math.max(0, Math.min(3, Math.floor(Number(stopCount) || 0)));
      const options = getVehicleOptionsWithFare(safeWeight, Boolean(isFragile), dist, safeStops);
      return {
        distanceKm: dist,
        weightKg: safeWeight,
        isFragile: Boolean(isFragile),
        stopCount: safeStops,
        recommendedVehicle: options[0]?.name || null,
        options,
      };
    },

    nearbyDrivers: ({ lat, lng, precision = 4, radiusKm = 25 }) => {
      return findNearbyDriversByGeohash({ lat, lng, precision, radiusKm });
    },

    systemHealth: () => {
      const lb = getLoadBalancerSnapshot();
      const rl = getRateLimitMetrics();
      return {
        status: lb.healthyCount > 0 ? 'healthy' : 'degraded',
        uptimeSec: Math.floor(process.uptime()),
        loadBalancerAlgorithm: lb.algorithm,
        healthyNodes: lb.healthyCount,
        totalNodes: lb.totalNodes,
        rateLimitTotal: rl.totalRequests,
        rateLimitBlocked: rl.blockedRequests,
        geocodingCircuitState: geocodingBreaker.getSnapshot().state,
        sandboxCircuitState: sandboxBreaker.getSnapshot().state,
        nodes: lb.nodes,
      };
    },

    myBookings: async ({ limit = 10 }) => {
      if (!user) {
        throw new Error('Authentication required to query myBookings. Log in first or query public fleet/systemHealth fields.');
      }
      const safeLimit = Math.max(1, Math.min(25, Number(limit) || 10));

      let result;
      if (user.role === 'admin') {
        result = await pool.query(
          `SELECT id, customer_id, driver_id, vehicle_type, status, estimated_fare, pickup_lat, pickup_lng, drop_lat, drop_lng, pickup_address, drop_address, created_at
           FROM bookings ORDER BY created_at DESC LIMIT $1`,
          [safeLimit]
        );
      } else if (user.role === 'driver') {
        result = await pool.query(
          `SELECT id, customer_id, driver_id, vehicle_type, status, estimated_fare, pickup_lat, pickup_lng, drop_lat, drop_lng, pickup_address, drop_address, created_at
           FROM bookings WHERE driver_id = $1 ORDER BY created_at DESC LIMIT $2`,
          [user.id, safeLimit]
        );
      } else {
        result = await pool.query(
          `SELECT id, customer_id, driver_id, vehicle_type, status, estimated_fare, pickup_lat, pickup_lng, drop_lat, drop_lng, pickup_address, drop_address, created_at
           FROM bookings WHERE customer_id = $1 ORDER BY created_at DESC LIMIT $2`,
          [user.id, safeLimit]
        );
      }

      const rows = result.rows || [];
      // DataLoader-style single batched query prevents GraphQL N+1 problem
      const allUserIds = rows.flatMap((r) => [r.customer_id, r.driver_id].filter(Boolean));
      const userMap = await batchLoadUsersByIds(allUserIds);

      return rows.map((r) => ({
        id: Number(r.id),
        vehicleType: r.vehicle_type || null,
        status: r.status || 'pending',
        estimatedFare: Number(r.estimated_fare) || 0,
        distanceKm: calculateDistanceKm(r.pickup_lat, r.pickup_lng, r.drop_lat, r.drop_lng),
        pickupAddress: r.pickup_address || null,
        dropAddress: r.drop_address || null,
        createdAt: r.created_at ? String(r.created_at) : null,
        customer: r.customer_id && userMap.has(Number(r.customer_id))
          ? userMap.get(Number(r.customer_id))
          : null,
        driver: r.driver_id && userMap.has(Number(r.driver_id))
          ? userMap.get(Number(r.driver_id))
          : null,
      }));
    },
  };

  return graphql({
    schema,
    source: query,
    rootValue,
    variableValues: variables && typeof variables === 'object' ? variables : {},
    operationName: typeof operationName === 'string' ? operationName : undefined,
  });
};
