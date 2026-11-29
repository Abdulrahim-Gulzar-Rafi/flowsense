// Traffic signals at every junction where 3+ roads meet.
// Roads that face each other (≈ straight through) share a green phase, like a real junction;
// the remaining road(s) get their own phase. Phases take turns.
//  • Fixed mode: every phase gets the same green time.
//  • Adaptive mode (AI feature 3): the busiest phase goes next, and its green time grows with
//    the number of vehicles waiting → busier roads get more green, empty roads get none.
import { CONFIG } from './config';
import type { Network } from './network';
import type { SignalState, SimState } from './state';
import { laneKey } from './state';

/** Compass bearing (degrees) of a road as it leaves junction `jId`. */
function bearingFrom(net: Network, jId: string, roadId: string): number {
  const r = net.roads.get(roadId)!;
  const pts = r.from === jId ? r.points : [...r.points].reverse();
  const [a, b] = [pts[0], pts[1]];
  const dx = (b[1] - a[1]) * Math.cos((a[0] * Math.PI) / 180);
  const dy = b[0] - a[0];
  return ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
}

/** Group a junction's roads into phases: pair roads that point in roughly opposite directions. */
function buildPhases(net: Network, jId: string, roads: string[]): string[][] {
  const left = [...roads];
  const phases: string[][] = [];
  while (left.length > 1) {
    let best: [number, number] | null = null;
    let bestErr = 55; // must be within 55° of perfectly opposite
    for (let i = 0; i < left.length; i++)
      for (let k = i + 1; k < left.length; k++) {
        const diff = Math.abs(bearingFrom(net, jId, left[i]) - bearingFrom(net, jId, left[k]));
        const err = Math.abs(180 - Math.min(diff, 360 - diff));
        if (err < bestErr) { bestErr = err; best = [i, k]; }
      }
    if (!best) break;
    phases.push([left[best[0]], left[best[1]]]);
    left.splice(best[1], 1);
    left.splice(best[0], 1);
  }
  for (const r of left) phases.push([r]);
  return phases;
}

export function createSignals(net: Network): Map<string, SignalState> {
  const signals = new Map<string, SignalState>();
  for (const j of net.junctionList) {
    if (j.roads.length < 3) continue; // a simple bend where 2 roads meet needs no signal
    signals.set(j.id, {
      junctionId: j.id, phases: buildPhases(net, j.id, j.roads),
      current: 0, remaining: CONFIG.fixedGreen, greenFor: CONFIG.fixedGreen, lastServed: [],
    });
  }
  return signals;
}

/** Vehicles on `roadId` heading towards junction `jId` and within 250 m of it. */
export function waitingOnArm(state: SimState, net: Network, jId: string, roadId: string): number {
  const road = net.roads.get(roadId)!;
  const dir: 1 | -1 = road.to === jId ? 1 : -1;
  const lane = state.lanes.get(laneKey(roadId, dir)) ?? [];
  let n = 0;
  for (const v of lane) if (v.s > road.length - 250) n++;
  return n;
}

const waitingInPhase = (state: SimState, net: Network, sig: SignalState, p: number) =>
  Math.max(...sig.phases[p].map((r) => waitingOnArm(state, net, sig.junctionId, r)));

export function stepSignals(state: SimState, net: Network, dt: number) {
  for (const sig of state.signals.values()) {
    sig.remaining -= dt;
    if (sig.remaining > 0) continue;

    const n = sig.phases.length;
    let next = (sig.current + 1) % n; // fixed mode: simple rotation
    if (state.adaptiveSignals) {
      // Adaptive: serve the phase with the most waiting vehicles next. Waiting time adds a bonus
      // (+100% per minute unserved) so a quiet road is never starved of green forever.
      let best = -1;
      for (let p = 0; p < n; p++) {
        if (p === sig.current) continue;
        const waitedMin = (state.time - (sig.lastServed[p] ?? 0)) / 60;
        const score = waitingInPhase(state, net, sig, p) * (1 + waitedMin);
        if (score > best) { best = score; next = p; }
      }
      if (best === 0 && waitingInPhase(state, net, sig, sig.current) > 0) next = sig.current; // nobody else waiting
    }
    sig.lastServed[sig.current] = state.time;
    sig.current = next;
    sig.greenFor = state.adaptiveSignals
      ? Math.min(CONFIG.adaptiveMaxGreen, CONFIG.adaptiveMinGreen + CONFIG.adaptivePerVehicle * waitingInPhase(state, net, sig, next))
      : CONFIG.fixedGreen;
    sig.remaining = sig.greenFor;
  }
}

/** May a vehicle on `roadId` cross junction `jId` right now? */
export function isGreen(state: SimState, jId: string, roadId: string): boolean {
  const sig = state.signals.get(jId);
  return !sig || sig.phases[sig.current].includes(roadId);
}
