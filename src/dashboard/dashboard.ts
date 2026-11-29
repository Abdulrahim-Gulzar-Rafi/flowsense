// Right-hand sidebar: KPI tiles, the two charts and the alerts log. Reads sim state only.
import type { Simulation } from '../sim/engine';
import { CONFIG } from '../sim/config';
import { formatClock } from '../sim/demand';
import type { Alert } from '../sim/state';
import { CityChart, TopRoadsChart } from './charts';

/** Short label for charts. If several stretches share a name (e.g. 'Guntakal Main Road'),
 *  add where that stretch leads: 'Guntakal Main Rd → Patha Guntakal'. */
function chartNames(names: string[]): string[] {
  const short = names.map((n) => n.split(' (')[0]);
  return names.map((n, i) => {
    if (short.filter((x) => x === short[i]).length === 1) return short[i];
    const to = n.match(/→ ([^)]+)\)/)?.[1] ?? '';
    return `${short[i].replace(/ Road$/, ' Rd')} → ${to}`;
  });
}

export class Dashboard {
  private el: Record<string, HTMLElement> = {};
  private city: CityChart;
  private top: TopRoadsChart;
  private renderedAlerts: string | null = null;
  private labels: string[];

  constructor(root: HTMLElement, private sim: Simulation) {
    root.innerHTML = `
      <button class="sheet-handle" data-k="handle" aria-expanded="false"><span class="grip"></span><span data-k="handleText">📊 Dashboard</span><span class="chev">▲</span></button>
      <div class="kpis">
        <div class="card kpi"><div class="kpi-label">🚗 Active vehicles</div><div class="kpi-value" data-k="vehicles">0</div><div class="kpi-sub" data-k="trips"></div></div>
        <div class="card kpi"><div class="kpi-label">⏱ Avg city speed</div><div class="kpi-value"><span data-k="speed">0</span><small>km/h</small></div><div class="kpi-sub" data-k="speedSub"></div></div>
        <div class="card kpi" data-k="congCard"><div class="kpi-label">🟥 Congested roads</div><div class="kpi-value"><span data-k="congested">0</span><small data-k="roadsTotal"></small></div><div class="kpi-sub" data-k="congSub"></div></div>
        <div class="card kpi" data-k="alertCard"><div class="kpi-label">🔔 Active alerts</div><div class="kpi-value" data-k="alerts">0</div><div class="kpi-sub" data-k="alertSub"></div></div>
      </div>
      <div class="card strip"><span>🚦 Waiting at red lights: <b data-k="waiting">0</b></span><span>🧭 Rerouted drivers: <b data-k="rerouted">0</b></span></div>
      <div class="card">
        <div class="card-title">City-wide density <span class="legend-inline"><span><i></i>actual</span><span><i class="dash"></i>AI forecast</span></span></div>
        <div class="chart tall" data-k="cityChart"></div>
      </div>
      <div class="card">
        <div class="card-title">Top 5 congested roads <small>live</small></div>
        <div class="chart" data-k="topChart"></div>
      </div>
      <div class="card alerts-card">
        <div class="card-title">Alerts log <small data-k="alertCount"></small></div>
        <div class="alerts" data-k="alertList"></div>
      </div>`;
    root.querySelectorAll<HTMLElement>('[data-k]').forEach((n) => (this.el[n.dataset.k!] = n));
    this.city = new CityChart(this.el.cityChart);
    this.top = new TopRoadsChart(this.el.topChart);
    this.el.roadsTotal.textContent = `/ ${sim.net.roadList.length}`;
    this.labels = chartNames(sim.net.roadList.map((r) => r.name));

    // On phones the sidebar is a bottom sheet: tap the handle to slide the charts up.
    this.el.handle.onclick = () => {
      const open = document.body.classList.toggle('sheet-open');
      this.el.handle.setAttribute('aria-expanded', String(open));
    };
  }

  /** Fast-changing numbers (called ~4×/s). */
  updateKpis() {
    const st = this.sim.state;
    const congested = [...st.roads.values()].filter((r) => r.congested).length;
    const active = st.alerts.filter((a) => a.status === 'active');
    let waiting = 0;
    for (const v of st.vehicles.values()) if (v.speed < 0.5) waiting++;
    const speed = this.sim.avgCitySpeedKmh();

    this.el.vehicles.textContent = String(st.vehicles.size);
    this.el.trips.textContent = `${st.completed} trips completed`;
    this.el.speed.textContent = speed.toFixed(0);
    this.el.speedSub.textContent = speed > 30 ? 'free-flowing' : speed > 20 ? 'slowing down' : 'heavy traffic';
    this.el.congested.textContent = String(congested);
    this.el.congSub.textContent = congested ? 'density above 75%' : 'all roads below 75%';
    this.el.congCard.classList.toggle('warn', congested > 0);
    this.el.alerts.textContent = String(active.length);
    const pred = active.filter((a) => a.kind === 'prediction').length;
    this.el.alertSub.textContent = pred ? `incl. ${pred} AI early warning${pred > 1 ? 's' : ''}` : 'congestion, incidents, predictions';
    this.el.alertCard.classList.toggle('warn', active.some((a) => a.kind !== 'prediction'));
    this.el.waiting.textContent = String(waiting);
    this.el.rerouted.textContent = String(st.rerouted);
    this.el.handleText.textContent = active.length
      ? `📊 Dashboard · ${active.length} active alert${active.length > 1 ? 's' : ''}`
      : '📊 Dashboard · charts & alerts';
  }

  /** Charts and log (called ~2×/s). */
  updateCharts() {
    const st = this.sim.state;
    this.city.update(st.cityHistory, st.cityForecast, st.time - (st.time % CONFIG.sampleEvery));
    const top = this.sim.net.roadList
      .map((r, i) => ({ name: this.labels[i], density: st.roads.get(r.id)!.smooth }))
      .sort((a, b) => b.density - a.density)
      .slice(0, 5);
    this.top.update(top);
    this.renderAlerts(st.alerts);
  }

  private renderAlerts(alerts: Alert[]) {
    const recent = alerts.slice(-80).reverse();
    const sig = recent.map((a) => `${a.id}${a.status}${a.severity}`).join();
    if (sig === this.renderedAlerts) return; // nothing changed, avoid re-rendering (keeps scroll position)
    this.renderedAlerts = sig;
    const active = alerts.filter((a) => a.status === 'active').length;
    this.el.alertCount.textContent = `${active} active · ${alerts.length} total`;
    if (!recent.length) {
      this.el.alertList.innerHTML = '<div class="alerts-empty">No alerts yet. Traffic is flowing normally.</div>';
      return;
    }
    const clock = (t: number) => formatClock(CONFIG.startClock + t).slice(0, 5);
    this.el.alertList.innerHTML = recent
      .map((a) => {
        const cls = a.kind === 'prediction' ? 'warning' : a.kind === 'incident' ? 'incident' : a.severity;
        const icon = a.kind === 'prediction' ? 'AI' : a.kind === 'incident' ? '🚧' : a.targetType === 'junction' ? '◎' : '!';
        const sev = a.kind === 'prediction' ? 'early warning' : a.severity;
        const status = a.status === 'active'
          ? `<span class="chip active ${a.kind === 'prediction' ? 'warning' : ''}">active</span>`
          : `<span class="chip resolved">${a.note ?? 'resolved'}</span>`;
        const when = a.status === 'resolved' && a.resolvedAt != null ? `${clock(a.startedAt)} → ${clock(a.resolvedAt)}` : `since ${clock(a.startedAt)}`;
        return `<div class="alert-row ${cls} ${a.status}">
          <div class="alert-icon">${icon}</div>
          <div><div class="alert-msg">${a.message}</div>
            <div class="alert-meta"><span class="chip sev">${sev}</span>${a.targetType === 'junction' ? 'Junction' : 'Road'} · ${when}</div></div>
          ${status}
        </div>`;
      })
      .join('');
  }
}
