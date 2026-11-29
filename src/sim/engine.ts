// The simulation engine. One call to step() = one tick = CONFIG.dt sim-seconds.
// Order inside a tick: spawn → signals → density → move → cross junctions → stats → alerts/AI.
// This file knows nothing about maps or HTML; the UI just reads `sim.state`.
import { forecastAhead } from '../ai/predict';
import { computeSuggestions, freeFlowWeight, liveWeight } from '../ai/reroute';
import { dijkstra } from '../ai/route';
import { findActive, raiseAlert, resolveAlert, updateCongestion, updatePredictions } from './alerts';
import { CONFIG } from './config';
import { demandAt } from './demand';
import { pointAlong, type Network } from './network';
import { makeRng, weightedPick } from './rng';
import { createSignals, isGreen, stepSignals } from './signals';
import { laneKey, type JunctionState, type RoadState, type SimState, type Vehicle, type VehicleType } from './state';

const TYPE_SPEED: Record<VehicleType, number> = { car: 1, bus: 0.8, ambulance: 1.25 };
const HISTORY_MAX = 150; // readings kept per road (= 5 sim-minutes)

export class Simulation {
  state!: SimState;
  private rnd!: () => number;
  /** Normal drivers take the fastest route under free-flow conditions (pre-computed once). */
  private staticRoutes = new Map<string, string[]>();

  /** demandScale: 1 = Hyderabad-level traffic; a small town like Guntakal uses less. */
  constructor(public readonly net: Network, private seed = 7, private demandScale = 1) {
    const w = freeFlowWeight(net);
    for (const a of net.junctionList)
      for (const b of net.junctionList)
        if (a.id !== b.id) this.staticRoutes.set(`${a.id}>${b.id}`, dijkstra(net.graph, a.id, b.id, w)!.edges);
    this.reset();
  }

  /** Simulated time of day in seconds since midnight. */
  get clock() {
    return CONFIG.startClock + this.state.time;
  }

  /** Start over. The network is pre-filled by running warm-up ticks so the map never starts empty. */
  reset(seed = this.seed, warmupTicks: number = CONFIG.warmupTicks) {
    const adaptive = this.state?.adaptiveSignals ?? true; // keep the user's toggle across resets
    this.rnd = makeRng(seed);
    const roads = new Map<string, RoadState>();
    for (const r of this.net.roadList)
      roads.set(r.id, {
        id: r.id, capacity: r.capacity, count: 0, density: 0, smooth: 0, avgSpeed: r.speedLimit, travelTime: r.length / r.speedLimit,
        history: [], forecast: [], forecastValue: 0, aboveSince: null, congested: false, predictionEndedAt: -Infinity,
      });
    const junctions = new Map<string, JunctionState>();
    for (const j of this.net.junctionList) junctions.set(j.id, { id: j.id, load: 0, aboveSince: null, congested: false });
    const lanes = new Map<string, Vehicle[]>();
    for (const r of this.net.roadList) {
      lanes.set(laneKey(r.id, 1), []);
      lanes.set(laneKey(r.id, -1), []);
    }
    this.state = {
      time: 0, vehicles: new Map(), lanes, roads, junctions,
      signals: createSignals(this.net),
      alerts: [], events: [], suggestions: [], cityHistory: [], cityForecast: [],
      rush: false, accidentRoad: null, accidentAt: null, adaptiveSignals: adaptive, surge: null,
      nextVehicleId: 1, nextAlertId: 1, spawned: 0, completed: 0, rerouted: 0,
    };
    for (let i = 0; i < warmupTicks; i++) this.step();
    this.state.events = [];
  }

  // ---------------------------------------------------------------- scenario controls
  setRush(on: boolean) {
    this.state.rush = on;
  }

  setAdaptiveSignals(on: boolean) {
    this.state.adaptiveSignals = on;
  }

  setSurge(surge: SimState['surge']) {
    this.state.surge = surge;
  }

  /** Crash on a road. Optionally say where (e.g. "Dharmaram Gate railway crossing") for the icon and alert. */
  triggerAccident(roadId: string, near?: { name: string; at: [number, number] }) {
    if (this.state.accidentRoad) this.clearAccident();
    const road = this.net.roads.get(roadId)!;
    this.state.accidentRoad = roadId;
    this.state.accidentAt = near?.at ?? null;
    this.state.roads.get(roadId)!.capacity = Math.max(1, Math.round(road.capacity * CONFIG.accidentCapacityFactor));
    raiseAlert(this.state, {
      kind: 'incident', targetType: 'road', targetId: roadId, location: road.name, severity: 'high',
      message: `🚧 Accident reported on ${road.name}${near ? ` near ${near.name}` : ''}: capacity −70%`,
    });
  }

  clearAccident() {
    const id = this.state.accidentRoad;
    if (!id) return;
    this.state.roads.get(id)!.capacity = this.net.roads.get(id)!.capacity;
    this.state.accidentRoad = null;
    this.state.accidentAt = null;
    const a = findActive(this.state, 'incident', id);
    if (a) resolveAlert(this.state, a, 'cleared');
  }

  // ---------------------------------------------------------------- main tick
  step() {
    const st = this.state;
    const dt = CONFIG.dt;
    st.time += dt;

    for (const v of st.vehicles.values()) {
      v.prevLat = v.lat;
      v.prevLng = v.lng;
    }

    this.spawn(dt);
    stepSignals(st, this.net, dt);
    this.updateDensity();
    this.moveVehicles(dt);
    this.crossJunctions();
    this.updatePositions();
    this.updateStats();
    updateCongestion(st, this.net);

    if (st.time % CONFIG.sampleEvery === 0) this.sample();
  }

  // ---------------------------------------------------------------- spawning
  private spawn(dt: number) {
    const st = this.state;
    const js = this.net.junctionList;
    const rate = CONFIG.baseSpawnRate * this.demandScale * demandAt(this.clock) * (st.rush ? CONFIG.rushMultiplier : 1);

    // Poisson-like arrivals: expected count = rate × dt, fractional part handled randomly.
    const count = (expected: number) => Math.floor(expected) + (this.rnd() < expected % 1 ? 1 : 0);

    for (let i = count(rate * dt); i > 0; i--) {
      const o = weightedPick(js, (j) => j.entryWeight, this.rnd);
      const d = weightedPick(js.filter((j) => j.id !== o.id), (j) => j.entryWeight, this.rnd);
      this.spawnVehicle(o.id, d.id);
    }
    if (st.surge) {
      for (let i = count(st.surge.rate * dt); i > 0; i--) {
        const o = st.surge.origins[Math.floor(this.rnd() * st.surge.origins.length)];
        const d = st.surge.dests[Math.floor(this.rnd() * st.surge.dests.length)];
        if (o !== d) this.spawnVehicle(o, d);
      }
    }
  }

  /**
   * Route choice. Normal drivers: free-flow fastest route.
   * Connected drivers, while reroute suggestions exist: Dijkstra on LIVE travel times,
   * avoiding the congested roads.
   */
  private planRoute(from: string, dest: string, connected: boolean): { edges: string[]; rerouted: boolean } {
    const normal = this.staticRoutes.get(`${from}>${dest}`)!;
    const sugg = this.state.suggestions;
    if (!connected || sugg.length === 0) return { edges: normal, rerouted: false };

    const avoid = new Set(sugg.map((s) => s.roadId));
    const smart =
      dijkstra(this.net.graph, from, dest, liveWeight(this.net, this.state), avoid) ??
      dijkstra(this.net.graph, from, dest, liveWeight(this.net, this.state));
    if (!smart) return { edges: normal, rerouted: false };
    return { edges: smart.edges, rerouted: smart.edges.join() !== normal.join() };
  }

  private spawnVehicle(origin: string, dest: string) {
    const st = this.state;
    if (st.vehicles.size >= CONFIG.maxVehicles) return;
    const connected = this.rnd() < CONFIG.connectedShare;
    const plan = this.planRoute(origin, dest, connected);
    const road = this.net.roads.get(plan.edges[0])!;
    const dir: 1 | -1 = road.from === origin ? 1 : -1;
    const lane = st.lanes.get(laneKey(road.id, dir))!;
    const last = lane[lane.length - 1];
    if (last && last.s < CONFIG.minGap) return; // entry blocked by a queue: trip not started
    if (this.isFull(road.id)) return;

    const r = this.rnd();
    const type: VehicleType = r < 0.015 ? 'ambulance' : r < 0.13 ? 'bus' : 'car';
    const p = pointAlong(road, dir === 1 ? 0 : road.length);
    const v: Vehicle = {
      id: st.nextVehicleId++, type, dest, route: [...plan.edges], roadId: road.id, dir, s: 0, enteredAt: st.time, speed: 0,
      connected, rerouted: plan.rerouted, replannedAt: origin,
      prevLat: p.lat, prevLng: p.lng, lat: p.lat, lng: p.lng, hx: p.dx * dir, hy: p.dy * dir,
    };
    if (plan.rerouted) st.rerouted++;
    st.vehicles.set(v.id, v);
    lane.push(v);
    st.roads.get(road.id)!.count++;
    st.spawned++;
  }

  /**
   * A road is full when it holds its normal capacity (the physical limit). During an accident
   * the *effective* capacity is lower, so density can exceed 100% — that is the jam we show.
   */
  private isFull(roadId: string) {
    return this.state.roads.get(roadId)!.count >= this.net.roads.get(roadId)!.capacity;
  }

  // ---------------------------------------------------------------- movement
  private updateDensity() {
    for (const rs of this.state.roads.values()) rs.count = 0;
    for (const v of this.state.vehicles.values()) this.state.roads.get(v.roadId)!.count++;
    for (const rs of this.state.roads.values()) rs.density = rs.count / rs.capacity;
  }

  /**
   * Speed model: speed = speedLimit × (1 − density), never below 12% of the limit.
   * Each lane is ordered front → back; a vehicle may not get closer than minGap to the one ahead,
   * and the front vehicle stops at the end of the road (the stop line).
   */
  private moveVehicles(dt: number) {
    for (const [key, lane] of this.state.lanes) {
      if (lane.length === 0) continue;
      const roadId = key.slice(0, key.lastIndexOf(':'));
      const road = this.net.roads.get(roadId)!;
      const rs = this.state.roads.get(roadId)!;
      const factor = Math.max(CONFIG.minSpeedFactor, 1 - rs.density) * (roadId === this.state.accidentRoad ? CONFIG.accidentSpeedFactor : 1);
      // At a green light the front of the queue pulls away at a normal pace ("saturation flow"),
      // otherwise a long queue could never drain.
      const dir = key.endsWith(':1') ? 1 : -1;
      const green = isGreen(this.state, dir === 1 ? road.to : road.from, roadId);
      for (let i = 0; i < lane.length; i++) {
        const v = lane[i];
        let want = road.speedLimit * TYPE_SPEED[v.type] * (v.type === 'ambulance' ? Math.max(0.35, factor) : factor);
        if (green && v.s > road.length - CONFIG.dischargeZone) want = Math.max(want, CONFIG.dischargeSpeed);
        const limit = i === 0 ? road.length : lane[i - 1].s - CONFIG.minGap;
        const next = Math.max(v.s, Math.min(v.s + want * dt, limit));
        v.speed = (next - v.s) / dt;
        v.s = next;
      }
    }
  }

  /** Front vehicles that reached the stop line leave, turn onto the next road, or wait for green. */
  private crossJunctions() {
    const st = this.state;
    for (const lane of st.lanes.values()) {
      const v = lane[0];
      if (!v) continue;
      const road = this.net.roads.get(v.roadId)!;
      if (v.s < road.length - 0.01) continue;
      const j = v.dir === 1 ? road.to : road.from;

      if (j === v.dest) {
        // Arrived: leave the network.
        this.recordTravelTime(v);
        st.roads.get(road.id)!.count--;
        lane.shift();
        st.vehicles.delete(v.id);
        st.completed++;
        continue;
      }

      // Connected vehicles re-plan once per junction while a reroute is active.
      if (v.connected && st.suggestions.length > 0 && v.replannedAt !== j) {
        v.replannedAt = j;
        const plan = this.planRoute(j, v.dest, true);
        v.route = [v.roadId, ...plan.edges];
        if (plan.rerouted && !v.rerouted) {
          v.rerouted = true;
          st.rerouted++;
        }
      }

      const nextId = v.route[1];
      if (!nextId) {
        lane.shift();
        st.vehicles.delete(v.id);
        continue;
      }
      if (v.type !== 'ambulance' && !isGreen(st, j, road.id)) continue; // red light: wait

      const next = this.net.roads.get(nextId)!;
      const ndir: 1 | -1 = next.from === j ? 1 : -1;
      const nlane = st.lanes.get(laneKey(nextId, ndir))!;
      const last = nlane[nlane.length - 1];
      if (last && last.s < CONFIG.minGap) continue; // no space on the next road
      if (this.isFull(nextId)) continue; // next road already holds its maximum number of vehicles

      this.recordTravelTime(v);
      st.roads.get(road.id)!.count--;
      st.roads.get(nextId)!.count++;
      lane.shift();
      v.route.shift();
      v.roadId = nextId;
      v.dir = ndir;
      v.s = 0;
      v.enteredAt = st.time;
      nlane.push(v);
    }
  }

  /** A vehicle finished a road: blend how long it took into that road's live travel time. */
  private recordTravelTime(v: Vehicle) {
    const rs = this.state.roads.get(v.roadId)!;
    rs.travelTime += 0.2 * (this.state.time - v.enteredAt - rs.travelTime);
  }

  private updatePositions() {
    for (const v of this.state.vehicles.values()) {
      const road = this.net.roads.get(v.roadId)!;
      const p = pointAlong(road, v.dir === 1 ? v.s : road.length - v.s);
      v.lat = p.lat;
      v.lng = p.lng;
      v.hx = p.dx * v.dir;
      v.hy = p.dy * v.dir;
    }
  }

  // ---------------------------------------------------------------- statistics
  private updateStats() {
    const st = this.state;
    const speedSum = new Map<string, number>();
    for (const v of st.vehicles.values()) speedSum.set(v.roadId, (speedSum.get(v.roadId) ?? 0) + v.speed);

    this.updateDensity(); // recount after vehicles moved between roads

    for (const r of this.net.roadList) {
      const rs = st.roads.get(r.id)!;
      const measured = rs.count ? speedSum.get(r.id)! / rs.count : r.speedLimit * Math.max(CONFIG.minSpeedFactor, 1 - rs.density);
      rs.avgSpeed += 0.1 * (measured - rs.avgSpeed); // smoothed, signals make it jumpy
      // Exponential smoothing: move 15% of the way towards the new value each tick.
      rs.smooth += CONFIG.smoothing * (Math.min(rs.density, 1.5) - rs.smooth);
    }

    // Junction load = average of its two busiest roads (a queue spilling into the junction).
    for (const j of this.net.junctionList) {
      const ds = j.roads.map((id) => st.roads.get(id)!.smooth).sort((a, b) => b - a);
      st.junctions.get(j.id)!.load = (ds[0] + (ds[1] ?? ds[0])) / 2;
    }
  }

  /** Every 2 sim-seconds: record history, run predictions, refresh reroute suggestions. */
  private sample() {
    const st = this.state;
    let sum = 0;
    for (const rs of st.roads.values()) {
      rs.history.push(rs.smooth);
      if (rs.history.length > HISTORY_MAX) rs.history.shift();
      sum += rs.smooth;
    }
    st.cityHistory.push(sum / st.roads.size);
    if (st.cityHistory.length > HISTORY_MAX) st.cityHistory.shift();
    const cityWindow = st.cityHistory.slice(-CONFIG.windowSize);
    st.cityForecast = cityWindow.length >= 10 ? forecastAhead(cityWindow, CONFIG.forecastSeconds / CONFIG.sampleEvery).series : [];

    updatePredictions(st, this.net);
    st.suggestions = computeSuggestions(this.net, st);
  }

  // ---------------------------------------------------------------- read helpers for the UI
  /** Average speed of all moving vehicles in km/h. */
  avgCitySpeedKmh(): number {
    const vs = this.state.vehicles;
    if (vs.size === 0) return 0;
    let s = 0;
    for (const v of vs.values()) s += v.speed;
    return (s / vs.size) * 3.6;
  }
}
