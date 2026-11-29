// Demo Mode: a scripted ~90-second story driven by simulation events.
// Each step waits for something to actually happen in the sim (with a timeout as a safety net),
// so the captions always match what the audience sees on the map.
import { ACCIDENT_ROAD } from '../data';
import type { Simulation } from '../sim/engine';

const ROAD = ACCIDENT_ROAD; // Tank Bund Rd, the star of the story
// Extra demo-only trips: from Liberty / Telugu Talli north over Tank Bund to Kavadiguda.
const SURGE = { origins: ['LIB', 'LTB'], dests: ['UTB'] };

interface Step {
  caption: (sim: Simulation) => string;
  enter?: (sim: Simulation) => void;
  /** Move on when this returns true (after at least minSec)… */
  until?: (sim: Simulation, since: number) => boolean;
  minSec?: number;
  /** …or after maxSec sim-seconds, whichever comes first. */
  maxSec: number;
}

const alertSince = (sim: Simulation, kind: string, since: number) =>
  sim.state.alerts.some((a) => a.kind === kind && a.targetId === ROAD && a.startedAt >= since);

const STEPS: Step[] = [
  {
    caption: () => '① Normal morning traffic around Hussain Sagar: roads are green and flowing',
    maxSec: 60,
  },
  {
    caption: () => '② Rush hour builds: traffic pours north over Tank Bund Road',
    enter: (sim) => {
      sim.setRush(true);
      sim.setSurge({ ...SURGE, rate: 0.3 });
    },
    until: (sim, since) => alertSince(sim, 'prediction', since),
    minSec: 60,
    maxSec: 300,
  },
  {
    caption: () => '③ AI early warning: the trend line says Tank Bund will jam in ~1–2 min',
    until: (sim, since) => alertSince(sim, 'congestion', since),
    minSec: 40,
    maxSec: 300,
  },
  {
    caption: () => '④ Prediction confirmed: Tank Bund Road turns red and a congestion alert is raised',
    until: (sim) => sim.state.suggestions.some((s) => s.roadId === ROAD),
    minSec: 30,
    maxSec: 120,
  },
  {
    caption: (sim) => {
      const s = sim.state.suggestions.find((x) => x.roadId === ROAD);
      if (!s) return `⑤ Smart rerouting active: ${sim.state.rerouted} connected drivers switched routes`;
      const via = s.detourRoads.map((id) => sim.net.roads.get(id)!.name.split(' (')[0]).join(' + ');
      return `⑤ Smart reroute via ${via} saves ~${(s.savingSec / 60).toFixed(1)} min. ${sim.state.rerouted} drivers switched`;
    },
    enter: (sim) => sim.setRush(false),
    minSec: 100,
    maxSec: 100,
  },
  {
    caption: (sim) =>
      `⑥ Traffic eases: rush hour passes and ${sim.state.rerouted} rerouted drivers relieve Tank Bund ` +
      `(${Math.round(sim.state.roads.get(ROAD)!.smooth * 100)}%)`,
    enter: (sim) => sim.setSurge(null),
    until: (sim) => !sim.state.roads.get(ROAD)!.congested,
    maxSec: 550,
  },
  {
    caption: (sim) =>
      sim.state.roads.get(ROAD)!.congested
        ? '⑦ Tank Bund is draining; its alert resolves automatically once density drops below 60%'
        : '⑦ Alert resolved: Tank Bund is flowing again. FlowSense kept the city moving',
    maxSec: 70,
  },
];

export class DemoMode {
  private step = -1;
  private stepStart = 0;
  running = false;

  constructor(
    private sim: Simulation,
    private onCaption: (text: string | null, step: number, total: number) => void,
  ) {}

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
    this.onCaption(null, 0, STEPS.length);
  }

  /** Call once per simulation tick. */
  update() {
    if (!this.running) return;
    const s = STEPS[this.step];
    const elapsed = this.sim.state.time - this.stepStart;
    const ready = elapsed >= (s.minSec ?? 0) && (s.until ? s.until(this.sim, this.stepStart) : false);
    if (ready || elapsed >= s.maxSec) {
      if (this.step + 1 >= STEPS.length) this.stop();
      else this.go(this.step + 1);
    } else if (this.sim.state.time % 10 === 0) {
      this.onCaption(s.caption(this.sim), this.step, STEPS.length); // refresh live numbers
    }
  }

  private go(i: number) {
    this.step = i;
    this.stepStart = this.sim.state.time;
    STEPS[i].enter?.(this.sim);
    this.onCaption(STEPS[i].caption(this.sim), i, STEPS.length);
  }
}
