// Dijkstra's shortest-path algorithm, written out by hand.
// Used for smart rerouting: edge weight = road length / current speed = live travel time.

export interface GraphEdge { id: string; from: string; to: string }
export interface Graph { nodes: string[]; edges: GraphEdge[] }
export interface Route { nodes: string[]; edges: string[]; cost: number }

/** Cost of travelling along `edge` starting at node `fromNode`. Return Infinity to forbid it. */
export type WeightFn = (edge: GraphEdge, fromNode: string) => number;

/**
 * Finds the cheapest path from `start` to `goal` on an undirected graph.
 * Roads listed in `avoid` are skipped entirely (e.g. a congested or blocked road).
 * Returns null if the goal cannot be reached.
 */
export function dijkstra(
  graph: Graph,
  start: string,
  goal: string,
  weight: WeightFn,
  avoid: Set<string> = new Set(),
): Route | null {
  if (start === goal) return { nodes: [start], edges: [], cost: 0 };

  const dist = new Map<string, number>();
  const prev = new Map<string, { node: string; edge: string }>();
  const done = new Set<string>();
  for (const n of graph.nodes) dist.set(n, Infinity);
  dist.set(start, 0);

  while (true) {
    // 1. Pick the unfinished node with the smallest known distance.
    //    (A simple scan is fine for a city-sized graph of a few dozen junctions.)
    let u: string | null = null;
    let best = Infinity;
    for (const [n, d] of dist) {
      if (!done.has(n) && d < best) {
        best = d;
        u = n;
      }
    }
    if (u === null || u === goal) break;
    done.add(u);

    // 2. "Relax" every road leaving u: is going through u a shorter way to the neighbour?
    for (const e of graph.edges) {
      if (avoid.has(e.id) || (e.from !== u && e.to !== u)) continue;
      const v = e.from === u ? e.to : e.from;
      if (done.has(v)) continue;
      const w = weight(e, u);
      if (!Number.isFinite(w) || w < 0) continue;
      const alt = best + w;
      if (alt < dist.get(v)!) {
        dist.set(v, alt);
        prev.set(v, { node: u, edge: e.id });
      }
    }
  }

  const cost = dist.get(goal);
  if (cost === undefined || !Number.isFinite(cost)) return null;

  // 3. Walk backwards from the goal to rebuild the path.
  const nodes = [goal];
  const edges: string[] = [];
  let cur = goal;
  while (cur !== start) {
    const p = prev.get(cur)!;
    edges.unshift(p.edge);
    nodes.unshift(p.node);
    cur = p.node;
  }
  return { nodes, edges, cost };
}
