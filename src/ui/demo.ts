// Demo Mode: a scripted ~90-second story driven by simulation events.
// Each step waits for something to actually happen in the sim (with a timeout as a safety net),
// so the captions always match what the audience sees on the map.
// The story is the same for every city; it focuses on the city's `accidentRoad`.
import { shortRoadName, type City } from '../data/cities';
import type { Simulation } from '../sim/engine';

interface Step {
  caption: (sim: Simulation) => string;
  enter?: (sim: Simulation) => void;
  /** Move on when this returns true (after at least minSec)… */
  until?: (sim: Simulation, since: number) => boolean;
  minSec?: number;
  /** …or after maxSec sim-seconds, whichever comes first. */
  maxSec: number;
}

function buildSteps(city: City): Step[] {
  const ROAD = city.accidentRoad;
  const road = shortRoadName(city.network.roads.get(ROAD)!.name);
  const alertSince = (sim: Simulation, kind: string, since: number) =>
    sim.state.alerts.some((a) => a.kind === kind && a.targetId === ROAD && a.startedAt >= since);
  const pct = (sim: Simulation) => Math.round(sim.state.roads.get(ROAD)!.smooth * 100);

  return [
    {
      caption: () => `① Normal morning traffic in ${city.name}: roads are green and flowing`,
      maxSec: 60,
    },
    {
      caption: () => `② Rush hour builds: traffic pours onto ${road}`,
      enter: (sim) => {
        sim.setRush(true);
        sim.setSurge(city.demoSurge);
      },
      until: (sim, since) => alertSince(sim, 'prediction', since),
      minSec: 60,
      maxSec: 300,
    },
    {
      caption: () => `③ AI early warning: the trend line says ${road} will jam in ~1–2 min`,
      until: (sim, since) => alertSince(sim, 'congestion', since),
      minSec: 40,
      maxSec: 300,
    },
    {
      caption: () => `④ Prediction confirmed: ${road} turns red and a congestion alert is raised`,
      until: (sim) => sim.state.suggestions.some((s) => s.roadId === ROAD),
      minSec: 30,
      maxSec: 120,
    },
    {
      caption: (sim) => {
        const s = sim.state.suggestions.find((x) => x.roadId === ROAD);
        if (!s) return `⑤ Smart rerouting active: ${sim.state.rerouted} connected drivers switched routes`;
        const via = s.detourRoads.map((id) => shortRoadName(sim.net.roads.get(id)!.name));
        const viaText = [...new Set(via)].join(' + ');
        return `⑤ Smart reroute via ${viaText} saves ~${(s.savingSec / 60).toFixed(1)} min. ${sim.state.rerouted} drivers switched`;
      },
      enter: (sim) => sim.setRush(false),
      minSec: 100,
      maxSec: 100,
    },
    {
      caption: (sim) => `⑥ Traffic eases: rush hour passes and ${sim.state.rerouted} rerouted drivers relieve ${road} (${pct(sim)}%)`,
      enter: (sim) => sim.setSurge(null),
      until: (sim, since) => !sim.state.roads.get(ROAD)!.congested && alertSince(sim, 'congestion', since - 1000),
      maxSec: 550,
    },
    {
      caption: (sim) =>
        sim.state.roads.get(ROAD)!.congested
          ? `⑦ ${road} is draining; its alert resolves automatically once density drops below 60%`
          : `⑦ Alert resolved: ${road} is flowing again. FlowSense kept the city moving`,
      maxSec: 70,
    },
  ];
}

export class DemoMode {
  private step = -1;
  private stepStart = 0;
  private steps: Step[];
  running = false;

  constructor(
    private sim: Simulation,
    city: City,
    private onCaption: (text: string | null, step: number, total: number) => void,
  ) {
    this.steps = buildSteps(city);
  }

  start() {
    this.sim.reset();
    this.running = true;
    this.go(0);
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    this.step = -1;
    this.sim.setSurge(null);
    this.sim.setRush(false);
    this.onCaption(null, 0, this.steps.length);
  }

  /** Call once per simulation tick. */
  update() {
    if (!this.running) return;
    const s = this.steps[this.step];
    const elapsed = this.sim.state.time - this.stepStart;
    const ready = elapsed >= (s.minSec ?? 0) && (s.until ? s.until(this.sim, this.stepStart) : false);
    if (ready || elapsed >= s.maxSec) {
      if (this.step + 1 >= this.steps.length) this.stop();
      else this.go(this.step + 1);
    } else if (this.sim.state.time % 10 === 0) {
      this.onCaption(s.caption(this.sim), this.step, this.steps.length); // refresh live numbers
    }
  }

  private go(i: number) {
    this.step = i;
    this.stepStart = this.sim.state.time;
    this.steps[i].enter?.(this.sim);
    this.onCaption(this.steps[i].caption(this.sim), i, this.steps.length);
  }
}
