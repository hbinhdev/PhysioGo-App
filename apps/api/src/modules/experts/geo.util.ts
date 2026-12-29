const EARTH_RADIUS_KM = 6371;
const KM_PER_DEG_LAT = 111.045;

export interface BoundingBox {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_KM * c;
}

export function getBoundingBox(
  lat: number,
  lng: number,
  radiusKm: number,
): BoundingBox {
  const deltaLat = radiusKm / KM_PER_DEG_LAT;
  const cosLat = Math.max(0.01, Math.cos(toRadians(lat)));
  const deltaLng = radiusKm / (KM_PER_DEG_LAT * cosLat);
  return {
    minLat: Math.max(-90, lat - deltaLat),
    maxLat: Math.min(90, lat + deltaLat),
    minLng: Math.max(-180, lng - deltaLng),
    maxLng: Math.min(180, lng + deltaLng),
  };
}

export function roundTo1Decimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function roundToNearest1000(value: number): number {
  return Math.round(value / 1000) * 1000;
}

export function calculateEstimatedTravelFeeVnd(
  distanceKm: number,
  freeTravelRadiusKm: number,
  extraKmFeeVnd: number,
): number {
  const billableKm = Math.max(0, distanceKm - Math.max(0, freeTravelRadiusKm));
  if (billableKm <= 0 || extraKmFeeVnd <= 0) return 0;
  return roundToNearest1000(billableKm * extraKmFeeVnd);
}

export function escapeLikePattern(input: string): string {
  return input.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
}
