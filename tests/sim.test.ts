import { describe, expect, it } from 'vitest';
import { ACCIDENT_ROAD, network } from '../src/data';
import { Simulation } from '../src/sim/engine';
import { DemoMode } from '../src/ui/demo';

describe('road network', () => {
  it('is a connected graph whose roads end on junctions', () => {
    expect(network.roadList.length).toBeGreaterThanOrEqual(12);
    expect(network.junctionList.length).toBeGreaterThanOrEqual(6);
    for (const j of network.junctionList) expect(j.roads.length).toBeGreaterThan(0);
  });
});

describe('simulation', () => {
  it('Demo Mode tells the whole story: warning → congestion → reroute → resolved', () => {
    const sim = new Simulation(network);
    const captions: string[] = [];
    const demo = new DemoMode(sim, (t) => t && captions.push(t));
    demo.start();
    const t0 = sim.state.time;
    for (let i = 0; i < 2000 && demo.running; i++) {
      sim.step();
      demo.update();
    }
    expect(demo.running).toBe(false);
    const tankBund = sim.state.alerts.filter((a) => a.targetId === ACCIDENT_ROAD && a.startedAt >= t0);
    const prediction = tankBund.find((a) => a.kind === 'prediction');
    const congestion = tankBund.find((a) => a.kind === 'congestion');
    expect(prediction).toBeDefined();
    expect(congestion).toBeDefined();
    expect(prediction!.startedAt).toBeLessThan(congestion!.startedAt); // warned BEFORE it happened
    expect(congestion!.status).toBe('resolved');
    expect(sim.state.rerouted).toBeGreaterThan(10);
    expect(captions.some((c) => c.includes('saves ~'))).toBe(true);
  });

  it('an accident turns the road red and a reroute is suggested; clearing it recovers', () => {
    const sim = new Simulation(network);
    sim.triggerAccident(ACCIDENT_ROAD);
    for (let i = 0; i < 500; i++) sim.step();
    expect(sim.state.roads.get(ACCIDENT_ROAD)!.congested).toBe(true);
    expect(sim.state.suggestions.some((s) => s.roadId === ACCIDENT_ROAD && s.savingSec > 0)).toBe(true);
    sim.clearAccident();
    for (let i = 0; i < 400; i++) sim.step();
    expect(sim.state.roads.get(ACCIDENT_ROAD)!.congested).toBe(false);
  });

  it('adaptive signals leave fewer vehicles waiting than fixed timers', () => {
    const stopped = (adaptive: boolean) => {
      const sim = new Simulation(network, 3);
      sim.setAdaptiveSignals(adaptive);
      sim.setRush(true);
      let total = 0;
      for (let i = 0; i < 600; i++) {
        sim.step();
        for (const v of sim.state.vehicles.values()) if (v.speed < 0.5) total++;
      }
      return total;
    };
    expect(stopped(true)).toBeLessThan(stopped(false));
  });
});
