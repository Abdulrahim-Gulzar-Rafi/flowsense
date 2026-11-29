// Plain data describing the simulation at one moment. Rendering code only READS this.

export type VehicleType = 'car' | 'bus' | 'ambulance';

export interface Vehicle {
  id: number;
  type: VehicleType;
  dest: string;          // destination junction id
  route: string[];       // remaining road ids, route[0] = current road
  roadId: string;
  dir: 1 | -1;           // 1 = travelling from road.from → road.to, -1 = the reverse
  s: number;             // metres travelled along the current road
  enteredAt: number;     // sim time the vehicle entered the current road
  speed: number;         // m/s (actual, this tick)
  connected: boolean;    // uses FlowSense navigation → follows suggested reroutes
  rerouted: boolean;     // has taken a reroute at least once
  replannedAt: string;   // junction where we last re-planned (avoid repeating)
  // positions for smooth drawing: renderer blends prev → cur between ticks
  prevLat: number; prevLng: number;
  lat: number; lng: number;
  hx: number; hy: number; // heading (east, north) for lane offset
}

export interface RoadState {
  id: string;
  capacity: number;      // current capacity (drops during an accident)
  count: number;         // vehicles on the road right now
  density: number;       // count / capacity (raw)
  smooth: number;        // smoothed density (used for colours, alerts, AI)
  avgSpeed: number;      // m/s, smoothed average speed of vehicles on the road
  travelTime: number;    // s, smoothed time vehicles recently needed to drive the whole road
  history: number[];     // smoothed density, one reading every CONFIG.sampleEvery sim-seconds
  forecast: number[];    // predicted readings from "now" forward (dashed line)
  forecastValue: number; // predicted density 2 sim-minutes ahead
  aboveSince: number | null; // sim time density first went above 75%
  congested: boolean;
  predictionEndedAt: number; // sim time the last early warning cleared (avoid re-warning at once)
}

export interface JunctionState {
  id: string;
  load: number;          // average of the two busiest connected roads
  aboveSince: number | null;
  congested: boolean;
}

export interface SignalState {
  junctionId: string;
  phases: string[][];    // groups of roads that get green together
  current: number;       // index of the phase that has green
  remaining: number;     // seconds of green left
  greenFor: number;      // length of the current green
  lastServed: number[];  // sim time each phase last had green (adaptive fairness)
}

export type AlertKind = 'congestion' | 'prediction' | 'incident';
export type Severity = 'high' | 'medium' | 'warning';

export interface Alert {
  id: number;
  kind: AlertKind;
  targetType: 'road' | 'junction';
  targetId: string;
  location: string;
  severity: Severity;
  status: 'active' | 'resolved';
  message: string;
  startedAt: number;     // sim time (s)
  resolvedAt: number | null;
  note?: string;         // e.g. "confirmed" for predictions that came true
}

export interface Suggestion {
  roadId: string;        // the congested road being avoided
  detourRoads: string[]; // roads of the alternative path
  detourNodes: string[];
  directSec: number;     // live travel time on the congested road
  detourSec: number;     // live travel time on the detour
  savingSec: number;
}

export type SimEvent =
  | { type: 'alert'; alert: Alert }
  | { type: 'resolved'; alert: Alert };

export interface SimState {
  time: number;          // sim-seconds since start/reset
  vehicles: Map<number, Vehicle>;
  lanes: Map<string, Vehicle[]>; // key "roadId:dir", ordered front (index 0) → back
  roads: Map<string, RoadState>;
  junctions: Map<string, JunctionState>;
  signals: Map<string, SignalState>;
  alerts: Alert[];
  events: SimEvent[];    // new events since the UI last drained them
  suggestions: Suggestion[];
  cityHistory: number[]; // network-wide average density readings
  cityForecast: number[];
  // scenario switches
  rush: boolean;
  accidentRoad: string | null;
  accidentAt: [number, number] | null; // exact spot of the crash (for the 🚧 icon), if known
  adaptiveSignals: boolean;
  surge: { origins: string[]; dests: string[]; rate: number } | null; // demo-only extra trips
  // counters
  nextVehicleId: number;
  nextAlertId: number;
  spawned: number;
  completed: number;
  rerouted: number;
}

export const laneKey = (roadId: string, dir: 1 | -1) => `${roadId}:${dir}`;
