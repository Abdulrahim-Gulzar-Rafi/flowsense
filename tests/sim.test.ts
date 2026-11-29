import { describe, expect, it } from 'vitest';
import { CITIES } from '../src/data/cities';
import { Simulation } from '../src/sim/engine';
import { DemoMode } from '../src/ui/demo';

describe.each(Object.values(CITIES))('$name', (city) => {
  const net = city.network;
  const ROAD = city.demoRoad;
  const ACC = city.accident.road;

  it('road network is a graph whose roads end on junctions', () => {
    expect(net.roadList.length).toBeGreaterThanOrEqual(12);
    expect(net.junctionList.length).toBeGreaterThanOrEqual(6);
    for (const j of net.junctionList) expect(j.roads.length).toBeGreaterThan(0);
    expect(net.roads.has(ROAD)).toBe(true);
  });

  it('Demo Mode tells the whole story: warning → congestion → reroute → resolved', () => {
    const sim = new Simulation(net, 7, city.demandScale);
    const captions: string[] = [];
    const demo = new DemoMode(sim, city, (t) => t && captions.push(t));
    demo.start();
    const t0 = sim.state.time;
    for (let i = 0; i < 2000 && demo.running; i++) {
      sim.step();
      demo.update();
    }
    expect(demo.running).toBe(false);
    const story = sim.state.alerts.filter((a) => a.targetId === ROAD && a.startedAt >= t0);
    const prediction = story.find((a) => a.kind === 'prediction');
    const congestion = story.find((a) => a.kind === 'congestion');
    expect(prediction).toBeDefined();
    expect(congestion).toBeDefined();
    expect(prediction!.startedAt).toBeLessThan(congestion!.startedAt); // warned BEFORE it happened
    expect(congestion!.status).toBe('resolved');
    expect(sim.state.rerouted).toBeGreaterThan(10);
    expect(captions.some((c) => c.includes('saves ~'))).toBe(true);
  });

  it('an accident turns the road red and a reroute is suggested; clearing it recovers', () => {
    const sim = new Simulation(net, 7, city.demandScale);
    sim.triggerAccident(ACC, city.accident.near);
    expect(sim.state.accidentAt).toEqual(city.accident.near?.at ?? null);
    for (let i = 0; i < 700; i++) sim.step();
    expect(sim.state.roads.get(ACC)!.congested).toBe(true);
    expect(sim.state.suggestions.some((s) => s.roadId === ACC && s.savingSec > 0)).toBe(true);
    sim.clearAccident();
    for (let i = 0; i < 400; i++) sim.step();
    expect(sim.state.roads.get(ACC)!.congested).toBe(false);
    expect(sim.state.accidentAt).toBeNull();
  });

  it('adaptive signals leave fewer vehicles waiting than fixed timers', () => {
    const stopped = (adaptive: boolean) => {
      const sim = new Simulation(net, 3, city.demandScale);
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
