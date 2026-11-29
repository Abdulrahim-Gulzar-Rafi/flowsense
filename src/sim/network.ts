// Turns the GeoJSON file into a road graph: junctions are nodes, roads are edges.
import type { Graph } from '../ai/route';

export type LatLng = [number, number];

export interface Junction {
  id: string;
  name: string;
  lat: number;
  lng: number;
  entryWeight: number; // how many trips start/end here (relative)
  roads: string[];     // ids of roads touching this junction
}

export interface Road {
  id: string;
  name: string;
  from: string;        // junction id at the first coordinate
  to: string;          // junction id at the last coordinate
  points: LatLng[];    // polyline as [lat, lng]
  cum: number[];       // cumulative distance (m) at each point
  length: number;      // metres
  capacity: number;    // max vehicles (normal conditions)
  speedLimitKmh: number;
  speedLimit: number;  // m/s
}

export interface Network {
  junctions: Map<string, Junction>;
  roads: Map<string, Road>;
  junctionList: Junction[];
  roadList: Road[];
  graph: Graph;
}

interface Feature {
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown };
}

/** Great-circle distance in metres between two [lat, lng] points. */
export function haversine(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const rad = Math.PI / 180;
  const dLat = (b[0] - a[0]) * rad;
  const dLng = (b[1] - a[1]) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function buildNetwork(geojson: { features: Feature[] }): Network {
  const junctions = new Map<string, Junction>();
  const roads = new Map<string, Road>();

  for (const f of geojson.features) {
    if (f.properties.kind !== 'junction') continue;
    const [lng, lat] = f.geometry.coordinates as [number, number];
    const id = String(f.properties.id);
    junctions.set(id, {
      id, lat, lng, roads: [],
      name: String(f.properties.name),
      entryWeight: Number(f.properties.entryWeight ?? 1),
    });
  }

  // A road endpoint must sit on a junction (within 15 m) so the network is a proper graph.
  const findJunction = (p: LatLng, roadId: string): string => {
    for (const j of junctions.values()) if (haversine(p, [j.lat, j.lng]) < 15) return j.id;
    throw new Error(`Road ${roadId} has an endpoint that is not on a junction`);
  };

  for (const f of geojson.features) {
    if (f.properties.kind !== 'road') continue;
    const id = String(f.properties.id);
    const points = (f.geometry.coordinates as [number, number][]).map(([lng, lat]) => [lat, lng] as LatLng);
    const cum = [0];
    for (let i = 1; i < points.length; i++) cum.push(cum[i - 1] + haversine(points[i - 1], points[i]));
    const from = findJunction(points[0], id);
    const to = findJunction(points[points.length - 1], id);
    const speedLimitKmh = Number(f.properties.speedLimit);
    roads.set(id, {
      id, from, to, points, cum,
      name: String(f.properties.name),
      length: cum[cum.length - 1],
      capacity: Number(f.properties.capacity),
      speedLimitKmh,
      speedLimit: speedLimitKmh / 3.6,
    });
    junctions.get(from)!.roads.push(id);
    junctions.get(to)!.roads.push(id);
  }

  const junctionList = [...junctions.values()];
  const roadList = [...roads.values()];
  return {
    junctions, roads, junctionList, roadList,
    graph: { nodes: junctionList.map((j) => j.id), edges: roadList.map((r) => ({ id: r.id, from: r.from, to: r.to })) },
  };
}

/**
 * Position at distance d (metres) from the road's `from` end, plus the unit heading
 * (dx = east, dy = north) of that stretch, used to offset the two directions into lanes.
 */
export function pointAlong(road: Road, d: number): { lat: number; lng: number; dx: number; dy: number } {
  const { points, cum } = road;
  const dist = Math.max(0, Math.min(road.length, d));
  let i = 1;
  while (i < cum.length - 1 && cum[i] < dist) i++;
  const segLen = cum[i] - cum[i - 1] || 1;
  const t = (dist - cum[i - 1]) / segLen;
  const a = points[i - 1];
  const b = points[i];
  const dx = (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180);
  const dy = b[0] - a[0];
  const n = Math.hypot(dx, dy) || 1;
  return { lat: a[0] + (b[0] - a[0]) * t, lng: a[1] + (b[1] - a[1]) * t, dx: dx / n, dy: dy / n };
}

export const otherEnd = (road: Road, junctionId: string) => (road.from === junctionId ? road.to : road.from);
