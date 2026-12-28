import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, GeometryObject, Topology } from 'topojson-specification';

export const WORLD_ATLAS_URL = 'assets/geo/countries-50m.json';

const MAX_LATITUDE = 85;
const ANTARCTICA_ID = '010';

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
}

export interface WorldGeometry {
  readonly land: Path2D;
  readonly borders: Path2D;
  readonly coast: Path2D;
}

export interface WorldBounds {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export function project(latitude: number, longitude: number): WorldPoint {
  const lat = Math.max(-MAX_LATITUDE, Math.min(MAX_LATITUDE, latitude));
  const phi = (lat * Math.PI) / 180;
  return {
    x: (longitude + 180) / 360,
    y: (1 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / Math.PI) / 2,
  };
}

export function boundsOf(points: readonly WorldPoint[]): WorldBounds | null {
  if (points.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  return { minX, minY, maxX, maxY };
}

export function boundsFromDegrees(
  south: number,
  west: number,
  north: number,
  east: number,
): WorldBounds {
  const a = project(north, west);
  const b = project(south, east);
  return { minX: a.x, minY: a.y, maxX: b.x, maxY: b.y };
}

export const BRAZIL_BOUNDS = boundsFromDegrees(-34.5, -74.5, 6, -33.5);
export const WORLD_BOUNDS = boundsFromDegrees(-56, -168, 74, 178);

export function insideBrazil(latitude: number, longitude: number): boolean {
  return latitude >= -34.5 && latitude <= 6 && longitude >= -74.5 && longitude <= -33.5;
}

type Ring = readonly (readonly number[])[];

function traceRing(path: Path2D, ring: Ring, close: boolean): void {
  let started = false;
  let previous = 0;
  let shift = 0;
  for (const position of ring) {
    const raw = position[0];
    const latitude = position[1];
    if (typeof raw !== 'number' || typeof latitude !== 'number') continue;
    // Formas que cruzam o antimeridiano (Fiji, Chukotka) saltam de +180 para -180;
    // sem desdobrar a longitude, o traço atravessaria o mapa inteiro.
    if (started) {
      if (raw - previous > 180) shift -= 360;
      else if (raw - previous < -180) shift += 360;
    }
    previous = raw;
    const longitude = raw + shift;
    const point = project(latitude, longitude);
    if (started) path.lineTo(point.x, point.y);
    else {
      path.moveTo(point.x, point.y);
      started = true;
    }
  }
  if (close && started) path.closePath();
}

function traceLines(path: Path2D, lines: readonly Ring[]): void {
  for (const line of lines) traceRing(path, line, false);
}

function idOf(geometry: GeometryObject): string {
  return geometry.id === undefined ? '' : String(geometry.id);
}

export async function loadWorldGeometry(signal?: AbortSignal): Promise<WorldGeometry> {
  const response = await fetch(WORLD_ATLAS_URL, { signal, credentials: 'omit' });
  if (!response.ok) throw new Error(`Contorno do mapa indisponível (${response.status})`);
  const topology = (await response.json()) as Topology;
  const countries = topology.objects['countries'] as GeometryCollection | undefined;
  if (countries === undefined || countries.type !== 'GeometryCollection') {
    throw new Error('Contorno do mapa em formato inesperado');
  }

  const kept: GeometryCollection = {
    type: 'GeometryCollection',
    geometries: countries.geometries.filter((geometry) => idOf(geometry) !== ANTARCTICA_ID),
  };

  const land = new Path2D();
  const collection = feature(topology, kept);
  for (const item of collection.features) {
    const geometry = item.geometry;
    if (geometry === null) continue;
    if (geometry.type === 'Polygon') {
      for (const ring of geometry.coordinates) traceRing(land, ring, true);
    } else if (geometry.type === 'MultiPolygon') {
      for (const polygon of geometry.coordinates) {
        for (const ring of polygon) traceRing(land, ring, true);
      }
    }
  }

  const borders = new Path2D();
  traceLines(borders, mesh(topology, kept, (a, b) => a !== b).coordinates);

  const coast = new Path2D();
  traceLines(coast, mesh(topology, kept, (a, b) => a === b).coordinates);

  return { land, borders, coast };
}
