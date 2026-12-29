import { describe, expect, it } from 'vitest';
import {
  calculateEstimatedTravelFeeVnd,
  escapeLikePattern,
  getBoundingBox,
  haversineDistanceKm,
  roundTo1Decimal,
  roundToNearest1000,
} from './geo.util.js';

describe('geo.util', () => {
  it('computes accurate Haversine distance between two Da Nang landmarks', () => {
    // Dragon Bridge area -> Thanh Khe
    const dist = haversineDistanceKm(16.0611, 108.2275, 16.0668, 108.1912);
    expect(dist).toBeGreaterThan(3.5);
    expect(dist).toBeLessThan(4.5);
  });

  it('returns 0 distance for identical coordinates', () => {
    expect(haversineDistanceKm(16.06, 108.22, 16.06, 108.22)).toBe(0);
  });

  it('builds a valid bounding box clamping latitude and longitude', () => {
    const box = getBoundingBox(16.06, 108.22, 50);
    expect(box.minLat).toBeLessThan(16.06);
    expect(box.maxLat).toBeGreaterThan(16.06);
    expect(box.minLng).toBeLessThan(108.22);
    expect(box.maxLng).toBeGreaterThan(108.22);

    const poleBox = getBoundingBox(89.9, 179.9, 50);
    expect(poleBox.maxLat).toBeLessThanOrEqual(90);
    expect(poleBox.maxLng).toBeLessThanOrEqual(180);
  });

  it('calculates estimated travel fee with free km threshold and rounding', () => {
    expect(calculateEstimatedTravelFeeVnd(2.5, 3, 15000)).toBe(0);
    expect(calculateEstimatedTravelFeeVnd(3, 3, 15000)).toBe(0);
    expect(calculateEstimatedTravelFeeVnd(5.2, 3, 15000)).toBe(33000);
    expect(calculateEstimatedTravelFeeVnd(5.23, 3, 15000)).toBe(33000);
    expect(calculateEstimatedTravelFeeVnd(5.26, 3, 15000)).toBe(34000);
  });

  it('rounds helpers correctly', () => {
    expect(roundTo1Decimal(3.456)).toBe(3.5);
    expect(roundToNearest1000(33400)).toBe(33000);
    expect(roundToNearest1000(33600)).toBe(34000);
  });

  it('escapes SQL LIKE wildcard characters safely', () => {
    expect(escapeLikePattern('100%_test\\name')).toBe('100\\%\\_test\\\\name');
  });
});
