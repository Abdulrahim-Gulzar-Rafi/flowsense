import { describe, expect, it } from 'vitest';
import { dijkstra, type Graph } from '../src/ai/route';

//   A ──1── B ──1── C
//   │               │
//   └──────5────────┘      plus D, which is disconnected
const graph: Graph = {
  nodes: ['A', 'B', 'C', 'D'],
  edges: [
    { id: 'ab', from: 'A', to: 'B' },
    { id: 'bc', from: 'B', to: 'C' },
    { id: 'ac', from: 'A', to: 'C' },
  ],
};
const cost: Record<string, number> = { ab: 1, bc: 1, ac: 5 };
const w = (e: { id: string }) => cost[e.id];

describe('dijkstra', () => {
  it('finds the cheapest path, not the one with fewest roads', () => {
    const r = dijkstra(graph, 'A', 'C', w)!;
    expect(r.edges).toEqual(['ab', 'bc']);
    expect(r.nodes).toEqual(['A', 'B', 'C']);
    expect(r.cost).toBe(2);
  });

  it('works in both directions on undirected roads', () => {
    expect(dijkstra(graph, 'C', 'A', w)!.edges).toEqual(['bc', 'ab']);
  });

  it('switches route when live travel time changes (congestion)', () => {
    const jammed = (e: { id: string }) => (e.id === 'bc' ? 10 : cost[e.id]);
    const r = dijkstra(graph, 'A', 'C', jammed)!;
    expect(r.edges).toEqual(['ac']);
    expect(r.cost).toBe(5);
  });

  it('avoids roads in the avoid set (reroute around a congested road)', () => {
    const r = dijkstra(graph, 'A', 'B', w, new Set(['ab']))!;
    expect(r.edges).toEqual(['ac', 'bc']);
    expect(r.cost).toBe(6);
  });

  it('returns null when the goal is unreachable', () => {
    expect(dijkstra(graph, 'A', 'D', w)).toBeNull();
    expect(dijkstra(graph, 'A', 'C', w, new Set(['ac', 'bc']))).toBeNull();
  });

  it('returns an empty route when start equals goal', () => {
    expect(dijkstra(graph, 'B', 'B', w)).toEqual({ nodes: ['B'], edges: [], cost: 0 });
  });
});
