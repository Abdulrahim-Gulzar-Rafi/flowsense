// Everything drawn on the Leaflet map except vehicles: roads coloured by density, junctions,
// alert pins, the accident icon and suggested reroutes. It only READS the simulation state.
import L from 'leaflet';
import type { Network, Road } from '../sim/network';
import type { Simulation } from '../sim/engine';
import type { Alert, Suggestion } from '../sim/state';
import { bandColor, bandLabel, COLORS } from './colors';
import { sparkline } from './sparkline';

export class MapView {
  readonly map: L.Map;
  private roadLines = new Map<string, L.Polyline>();
  private junctionEls = new Map<string, HTMLElement>();
  private alertPins = new Map<number, L.Marker>();
  private rerouteLines = new Map<string, L.Polyline>();
  private incident: L.Marker | null = null;
  private popup: { roadId: string; el: HTMLElement; popup: L.Popup } | null = null;

  constructor(container: HTMLElement, private net: Network, private sim: Simulation) {
    this.map = L.map(container, { zoomControl: true, attributionControl: true, preferCanvas: false, zoomSnap: 0.25 });
    this.map.zoomControl.setPosition('bottomright');
    // OpenStreetMap tiles (free, no API key), turned into a dark theme with a CSS filter (see .dark-tiles)
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      className: 'dark-tiles',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(this.map);

    this.fit();
    this.drawRoads();
    this.drawJunctions();
  }

  fit() {
    const pts = this.net.roadList.flatMap((r) => r.points);
    this.map.fitBounds(L.latLngBounds(pts), { padding: [40, 40] });
  }

  private drawRoads() {
    for (const road of this.net.roadList) {
      // dark casing underneath makes the coloured line readable on any tile
      L.polyline(road.points, { color: '#05080d', weight: 12, opacity: 0.85, className: 'road-casing', interactive: false }).addTo(this.map);
      const line = L.polyline(road.points, { color: COLORS.good, weight: 7, opacity: 0.95, className: 'road-line', lineCap: 'round', interactive: false }).addTo(this.map);
      // invisible, much wider line on top: easy to tap with a finger
      const hit = L.polyline(road.points, { color: '#000', weight: 24, opacity: 0, className: 'road-hit' }).addTo(this.map);
      hit.on('click', (e) => this.openRoadPopup(road, e.latlng));
      if (!L.Browser.mobile) hit.bindTooltip(road.name, { sticky: true, direction: 'top', opacity: 0.9 });
      this.roadLines.set(road.id, line);
    }
  }

  private drawJunctions() {
    for (const j of this.net.junctionList) {
      const html = `<div class="junction"><span class="ring"></span><span class="dot"></span><span class="jlabel">${j.name}</span></div>`;
      const m = L.marker([j.lat, j.lng], { icon: L.divIcon({ className: '', html, iconSize: [0, 0] }), keyboard: false, interactive: false }).addTo(this.map);
      this.junctionEls.set(j.id, m.getElement()!.firstElementChild as HTMLElement);
    }
  }

  private openRoadPopup(road: Road, at: L.LatLng) {
    const el = document.createElement('div');
    el.className = 'road-pop';
    const popup = L.popup({ minWidth: Math.min(290, window.innerWidth - 70), maxWidth: 320, autoPan: true, autoPanPaddingTopLeft: [10, 60] });
    popup.on('remove', () => { if (this.popup?.popup === popup) this.popup = null; });
    this.popup = { roadId: road.id, el, popup };
    this.renderPopup(); // fill content first so Leaflet measures the real size
    popup.setLatLng(at).setContent(el).openOn(this.map);
  }

  private renderPopup() {
    if (!this.popup) return;
    const road = this.net.roads.get(this.popup.roadId)!;
    const rs = this.sim.state.roads.get(road.id)!;
    const status = rs.congested ? 'Congested: alert active' : bandLabel(rs.smooth);
    const accident = this.sim.state.accidentRoad === road.id ? ' · 🚧 accident, capacity −70%' : '';
    this.popup.el.innerHTML = `
      <h3>${road.name}</h3>
      <div class="stats">
        <div>Vehicles<b>${rs.count}</b></div>
        <div>Density<b style="color:${bandColor(rs.smooth)}">${Math.round(rs.smooth * 100)}%</b></div>
        <div>Avg speed<b>${Math.round(rs.avgSpeed * 3.6)} <small>km/h</small></b></div>
      </div>
      ${sparkline(rs.history, rs.forecast)}
      <div class="spark-legend"><span>— last 5 min</span><span style="color:${COLORS.predict}">┄ AI forecast (2 min)</span><span style="color:${COLORS.bad}">┄ 75% line</span></div>
      <div class="status" style="color:${bandColor(rs.smooth)}">${status}${accident} · capacity ${rs.capacity} · limit ${road.speedLimitKmh} km/h · ${(road.length / 1000).toFixed(1)} km</div>`;
  }

  /** Called a few times per second by main.ts. */
  update() {
    const st = this.sim.state;

    for (const [id, line] of this.roadLines) {
      const d = st.roads.get(id)!.smooth;
      const path = line.getElement() as SVGPathElement | undefined;
      // style.stroke (not setStyle) so the CSS transition can fade between colours
      if (path) path.style.stroke = bandColor(d);
    }
    for (const [id, el] of this.junctionEls) el.classList.toggle('congested', st.junctions.get(id)!.congested);

    this.syncAlertPins(st.alerts.filter((a) => a.status === 'active' && a.targetType === 'road' && a.kind !== 'incident'));
    this.syncReroutes(st.suggestions.slice(0, 2));
    this.syncIncident(st.accidentRoad, st.accidentAt);
    this.renderPopup();
  }

  private midpoint(road: Road): L.LatLngExpression {
    const half = road.length / 2;
    let i = 1;
    while (i < road.cum.length - 1 && road.cum[i] < half) i++;
    const t = (half - road.cum[i - 1]) / (road.cum[i] - road.cum[i - 1] || 1);
    const [a, b] = [road.points[i - 1], road.points[i]];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  }

  private syncAlertPins(active: Alert[]) {
    // one pin per road: congestion wins over a prediction for the same road
    const byRoad = new Map<string, Alert>();
    for (const a of active) if (!byRoad.has(a.targetId) || a.kind === 'congestion') byRoad.set(a.targetId, a);
    const wanted = new Set([...byRoad.values()].map((a) => a.id));
    for (const [id, m] of this.alertPins) if (!wanted.has(id)) { m.remove(); this.alertPins.delete(id); }
    for (const a of byRoad.values()) {
      if (this.alertPins.has(a.id)) continue;
      const road = this.net.roads.get(a.targetId)!;
      const kind = a.kind === 'prediction' ? 'prediction' : 'congestion';
      const html = `<div class="alert-pin ${kind}"><span class="wave"></span><span class="core">${kind === 'prediction' ? '!' : '‼'}</span></div>`;
      const m = L.marker(this.midpoint(road), { icon: L.divIcon({ className: '', html, iconSize: [0, 0] }), interactive: false, zIndexOffset: 500 }).addTo(this.map);
      this.alertPins.set(a.id, m);
    }
  }

  /** Polyline following the detour roads in travel order. */
  private detourPath(s: Suggestion): L.LatLngExpression[] {
    const pts: L.LatLngExpression[] = [];
    s.detourRoads.forEach((rid, i) => {
      const r = this.net.roads.get(rid)!;
      const forward = r.from === s.detourNodes[i];
      pts.push(...(forward ? r.points : [...r.points].reverse()));
    });
    return pts;
  }

  private syncReroutes(suggestions: Suggestion[]) {
    const key = (s: Suggestion) => `${s.roadId}|${s.detourRoads.join(',')}`;
    const wanted = new Set(suggestions.map(key));
    for (const [k, line] of this.rerouteLines) if (!wanted.has(k)) { line.remove(); this.rerouteLines.delete(k); }
    for (const s of suggestions) {
      const k = key(s);
      if (this.rerouteLines.has(k)) continue;
      const line = L.polyline(this.detourPath(s), { color: COLORS.reroute, weight: 5, opacity: 1, className: 'reroute-line', interactive: false, lineCap: 'butt' }).addTo(this.map);
      this.rerouteLines.set(k, line);
    }
  }

  private syncIncident(roadId: string | null, at: [number, number] | null = null) {
    if (!roadId) { this.incident?.remove(); this.incident = null; return; }
    if (this.incident) return;
    const road = this.net.roads.get(roadId)!;
    this.incident = L.marker(at ?? this.midpoint(road), {
      icon: L.divIcon({ className: '', html: '<div class="incident-pin" title="Accident">🚧</div>', iconSize: [0, 0] }),
      interactive: false, zIndexOffset: 1000,
    }).addTo(this.map);
  }

  reset() {
    for (const m of this.alertPins.values()) m.remove();
    this.alertPins.clear();
    for (const l of this.rerouteLines.values()) l.remove();
    this.rerouteLines.clear();
    this.syncIncident(null);
    this.map.closePopup();
  }
}
