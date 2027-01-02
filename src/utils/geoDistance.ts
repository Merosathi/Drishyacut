import { GeoCoord, LocationStudioScene } from "../types/locationStudio";

const EARTH_RADIUS_M = 6_371_000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Great-circle Haversine distance between two coordinates in meters */
export function haversineMeters(a: GeoCoord, b: GeoCoord): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Format distance cleanly:
 * - Under 1 km: meters (e.g. "420 m")
 * - 1 km and above: kilometers (e.g. "2.45 km", "142.6 km", "14,320 km")
 */
export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return "0 m";
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  const km = meters / 1000;
  if (km < 10) return `${km.toFixed(2)} km`;
  if (km < 1000) return `${km.toFixed(1)} km`;
  return `${Math.round(km).toLocaleString("en-US")} km`;
}

export interface RouteDistanceSummary {
  /** Distance in meters for each consecutive segment: points[i] -> points[i + 1] */
  legs: number[];
  /** Total path distance summing every leg (start through all stops to end) */
  totalMeters: number;
  /** Straight-line distance from first point (start) directly to last point (end) */
  directMeters: number;
}

export function computeRouteDistanceSummary(points: GeoCoord[]): RouteDistanceSummary {
  if (points.length < 2) {
    return { legs: [], totalMeters: 0, directMeters: 0 };
  }
  const legs: number[] = [];
  let totalMeters = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const d = haversineMeters(points[i], points[i + 1]);
    legs.push(d);
    totalMeters += d;
  }
  const directMeters = haversineMeters(points[0], points[points.length - 1]);
  return { legs, totalMeters, directMeters };
}

/** Pick active points for distance display: route waypoints first, otherwise pins */
export function getDistanceSourcePoints(scene: LocationStudioScene): GeoCoord[] {
  const primaryRoute = scene.routes[0];
  if (primaryRoute && primaryRoute.points.length >= 2) {
    return primaryRoute.points;
  }
  if (scene.pins.length >= 2) {
    return scene.pins.map((p) => ({ lat: p.lat, lng: p.lng }));
  }
  return [];
}

/** Compute the midpoint coordinate along a segment (matching curved route arc lift) */
export function getSegmentMidpointGeo(a: GeoCoord, b: GeoCoord, curved: boolean): GeoCoord {
  const midLat = (a.lat + b.lat) / 2;
  const midLng = (a.lng + b.lng) / 2;
  if (!curved) return { lat: midLat, lng: midLng };
  const dLat = b.lat - a.lat;
  const dLng = b.lng - a.lng;
  const len = Math.hypot(dLat, dLng) || 0.01;
  const ctrlLat = midLat + (dLng / len) * (len * 0.18);
  const ctrlLng = midLng - (dLat / len) * (len * 0.18);
  // Quadratic Bezier value at t = 0.5
  return {
    lat: 0.25 * a.lat + 0.5 * ctrlLat + 0.25 * b.lat,
    lng: 0.25 * a.lng + 0.5 * ctrlLng + 0.25 * b.lng,
  };
}
