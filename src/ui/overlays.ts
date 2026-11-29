// Cards that float over the map: clock, reroute suggestions, legend and the Demo Mode caption.
import { COLORS } from '../map/colors';
import type { Simulation } from '../sim/engine';
import { demandAt, formatClock } from '../sim/demand';

export class Overlays {
  private clock: HTMLElement;
  private clockSub: HTMLElement;
  private pills: HTMLElement;
  private reroutes: HTMLElement;
  private caption: HTMLElement;
  private lastReroutes = '';

  constructor(root: HTMLElement, private sim: Simulation, private area: string) {
    root.insertAdjacentHTML('beforeend', `
      <div class="overlay clock-card glass">
        <div class="clock" data-o="clock">07:30</div>
        <div class="clock-sub" data-o="sub"></div>
        <div class="state-pills" data-o="pills"></div>
      </div>
      <div class="overlay reroute-box" data-o="reroutes"></div>
      <div class="overlay legend glass" data-o="legend">
        <button class="legend-toggle" data-o="legendBtn" aria-expanded="true">🗺️ Legend</button>
        <div class="legend-body">
        <h4>Road density</h4>
        <div class="legend-row"><span class="legend-line" style="background:${COLORS.good}"></span>Smooth &lt; 40%</div>
        <div class="legend-row"><span class="legend-line" style="background:${COLORS.busy}"></span>Busy 40–75%</div>
        <div class="legend-row"><span class="legend-line" style="background:${COLORS.bad}"></span>Congested &gt; 75%</div>
        <div class="legend-row"><span class="legend-dash"></span>Suggested reroute</div>
        <h4 style="margin-top:.45rem">Vehicles</h4>
        <div class="legend-grid">
          <div class="legend-row"><span class="legend-dot" style="background:#e2e8f0"></span>Car</div>
          <div class="legend-row"><span class="legend-dot" style="background:#5eead4"></span>FlowSense user</div>
          <div class="legend-row"><span class="legend-dot" style="background:#fbbf24;border-radius:2px"></span>Bus</div>
          <div class="legend-row"><span class="legend-dot" style="background:#ef4444;box-shadow:0 0 6px #ef4444"></span>Ambulance</div>
        </div>
        <h4 style="margin-top:.45rem">Alerts</h4>
        <div class="legend-grid">
          <div class="legend-row"><span class="legend-dot" style="background:${COLORS.bad}"></span>Congestion</div>
          <div class="legend-row"><span class="legend-dot" style="background:${COLORS.predict}"></span>AI prediction</div>
        </div>
        </div>
      </div>
      <div class="overlay caption glass" data-o="caption" hidden></div>`);
    const q = (k: string) => root.querySelector<HTMLElement>(`[data-o="${k}"]`)!;
    this.clock = q('clock');
    this.clockSub = q('sub');
    this.pills = q('pills');
    this.reroutes = q('reroutes');
    this.caption = q('caption');

    // Legend folds away; on phones it starts folded so it doesn't cover the map.
    const legend = q('legend');
    const btn = q('legendBtn');
    const setLegend = (open: boolean) => { legend.classList.toggle('collapsed', !open); btn.setAttribute('aria-expanded', String(open)); };
    setLegend(!window.matchMedia('(max-width: 900px)').matches);
    btn.onclick = () => setLegend(legend.classList.contains('collapsed'));
  }

  update(paused: boolean, speed: number) {
    const st = this.sim.state;
    const clock = this.sim.clock;
    this.clock.textContent = formatClock(clock);
    this.clockSub.textContent = `${this.area} · demand ${Math.round(demandAt(clock) * (st.rush ? 3 : 1) * 100)}%`;
    const pills = [
      paused ? '<span class="pill paused">⏸ Paused</span>' : `<span class="pill">▶ ${speed}x</span>`,
      st.rush ? '<span class="pill on">Rush hour ×3</span>' : '',
      st.accidentRoad ? '<span class="pill bad">🚧 Accident</span>' : '',
      `<span class="pill">Signals: ${st.adaptiveSignals ? 'adaptive' : 'fixed'}</span>`,
    ];
    this.pills.innerHTML = pills.join('');

    // Reroute suggestion cards (top centre of the map)
    const sugg = st.suggestions.slice(0, 2);
    const html = sugg
      .map((s) => {
        const road = this.sim.net.roads.get(s.roadId)!;
        // consecutive stretches can share a name (e.g. two parts of Station Road): list each name once
        const via = [...new Set(s.detourRoads.map((id) => this.sim.net.roads.get(id)!.name.split(' (')[0]))].join(' → ');
        const mins = s.savingSec / 60;
        return `<div class="reroute-card glass"><div class="big">🧭</div><div>
          <div class="t1">Suggested reroute saves <span class="save">~${mins.toFixed(1)} min</span></div>
          <div class="t2">Avoid ${road.name.split(' (')[0]} · via ${via}</div></div></div>`;
      })
      .join('');
    if (html !== this.lastReroutes) {
      // re-render only when the text changes so the slide-in animation doesn't replay constantly
      this.reroutes.innerHTML = html;
      this.lastReroutes = html;
    }
  }

  setCaption(text: string | null, step: number, total: number) {
    if (!text) {
      this.caption.hidden = true;
      return;
    }
    this.caption.hidden = false;
    const dots = Array.from({ length: total }, (_, i) => `<span class="${i <= step ? 'done' : ''}"></span>`).join('');
    this.caption.innerHTML = `<div class="caption-label">Demo mode · step ${step + 1} of ${total}</div><div class="caption-text">${text}</div><div class="caption-steps">${dots}</div>`;
  }
}
