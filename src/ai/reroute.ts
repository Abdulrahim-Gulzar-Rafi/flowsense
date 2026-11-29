// Smart rerouting (AI feature 2).
// Every road gets a live travel time = length / current speed, where
// current speed = speed limit × (1 − density). When a road is congested we run Dijkstra
// between its two ends with that road removed; if the detour is faster, we suggest it.
import { CONFIG } from '../sim/config';
import type { Network } from '../sim/network';
import type { SimState, Suggestion } from '../sim/state';
import { dijkstra, type WeightFn } from './route';

/**
 * Live travel time (seconds) for a whole road, i.e. length / current speed. Two estimates:
 *  • measured: how long vehicles actually took to drive the road recently, including waiting
 *    at its signal (like navigation apps using phone GPS data);
 *  • model:    length / (speed limit × (1 − density)).
 * We use whichever is worse, so a road that is filling up is penalised even before cars exit.
 */
export function liveTravelTime(net: Network, state: SimState, roadId: string): number {
  const road = net.roads.get(roadId)!;
  const rs = state.roads.get(roadId)!;
  const model = road.length / (road.speedLimit * Math.max(CONFIG.minSpeedFactor, 1 - rs.smooth));
  return Math.max(model, rs.travelTime);
}

export const liveWeight = (net: Network, state: SimState): WeightFn => (e) => liveTravelTime(net, state, e.id);
export const freeFlowWeight = (net: Network): WeightFn => (e) => {
  const r = net.roads.get(e.id)!;
  return r.length / r.speedLimit;
};

export function computeSuggestions(net: Network, state: SimState): Suggestion[] {
  const out: Suggestion[] = [];
  const weight = liveWeight(net, state);
  for (const road of net.roadList) {
    const rs = state.roads.get(road.id)!;
    if (!rs.congested) continue;
    const detour = dijkstra(net.graph, road.from, road.to, weight, new Set([road.id]));
    if (!detour) continue;
    const direct = liveTravelTime(net, state, road.id);
    const saving = direct - detour.cost;
    if (saving < CONFIG.minRerouteSaving) continue;
    out.push({
      roadId: road.id,
      detourRoads: detour.edges,
      detourNodes: detour.nodes,
      directSec: direct,
      detourSec: detour.cost,
      savingSec: saving,
    });
  }
  return out.sort((a, b) => b.savingSec - a.savingSec);
}
