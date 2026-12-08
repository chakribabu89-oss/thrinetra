import stationData from '../data/delhiMetroStations.json';

export interface MetroStation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  lines: string[];
}

export interface StationMatch {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  distanceM: number;
}

export const metroStations = stationData.stations as MetroStation[];

const coverage = metroStations.reduce(
  (bounds, station) => ({
    minLat: Math.min(bounds.minLat, station.latitude),
    maxLat: Math.max(bounds.maxLat, station.latitude),
    minLon: Math.min(bounds.minLon, station.longitude),
    maxLon: Math.max(bounds.maxLon, station.longitude),
  }),
  { minLat: Infinity, maxLat: -Infinity, minLon: Infinity, maxLon: -Infinity },
);

// A small margin avoids excluding someone standing at an outer station exit.
export const delhiMetroCoverage = {
  minLatitude: coverage.minLat - 0.03,
  maxLatitude: coverage.maxLat + 0.03,
  minLongitude: coverage.minLon - 0.03,
  maxLongitude: coverage.maxLon + 0.03,
};

export function distanceMeters(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

export function bearingDegrees(aLat: number, aLon: number, bLat: number, bLon: number) {
  const rad = Math.PI / 180;
  const startLat = aLat * rad;
  const endLat = bLat * rad;
  const deltaLon = (bLon - aLon) * rad;
  const y = Math.sin(deltaLon) * Math.cos(endLat);
  const x = Math.cos(startLat) * Math.sin(endLat) - Math.sin(startLat) * Math.cos(endLat) * Math.cos(deltaLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}

export function isInsideDelhiMetroCoverage(latitude: number, longitude: number) {
  return latitude >= delhiMetroCoverage.minLatitude
    && latitude <= delhiMetroCoverage.maxLatitude
    && longitude >= delhiMetroCoverage.minLongitude
    && longitude <= delhiMetroCoverage.maxLongitude;
}

export function nearestMetroStation(latitude: number, longitude: number): StationMatch | null {
  if (!isInsideDelhiMetroCoverage(latitude, longitude)) return null;
  let nearest: StationMatch | null = null;
  for (const station of metroStations) {
    const distanceM = distanceMeters(latitude, longitude, station.latitude, station.longitude);
    if (!nearest || distanceM < nearest.distanceM) {
      nearest = {
        id: station.id,
        name: station.name,
        latitude: station.latitude,
        longitude: station.longitude,
        distanceM: Math.round(distanceM),
      };
    }
  }
  return nearest;
}
