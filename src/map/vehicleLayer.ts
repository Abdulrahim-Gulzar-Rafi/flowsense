// Draws all vehicles as small dots on one <canvas> (much faster than hundreds of map markers).
// Positions are blended between the previous and current tick so motion looks smooth at 60 fps.
import L from 'leaflet';
import type { SimState } from '../sim/state';

const LANE_OFFSET = 3.5; // px: India drives on the LEFT, so each direction is drawn left of centre

export class VehicleLayer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private zooming = false;

  constructor(private map: L.Map) {
    const pane = map.createPane('vehicles');
    pane.style.zIndex = '450'; // above roads (400), below markers (600) and popups (700)
    pane.style.pointerEvents = 'none';
    this.canvas = L.DomUtil.create('canvas', 'vehicle-canvas', pane);
    this.ctx = this.canvas.getContext('2d')!;
    map.on('zoomstart', () => { this.zooming = true; this.canvas.style.display = 'none'; });
    map.on('zoomend', () => { this.zooming = false; this.canvas.style.display = ''; });
    map.on('resize', () => this.resize());
    this.resize();
  }

  private resize() {
    const size = this.map.getSize();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = size.x * dpr;
    this.canvas.height = size.y * dpr;
    this.canvas.style.width = `${size.x}px`;
    this.canvas.style.height = `${size.y}px`;
  }

  /** alpha ∈ [0,1): how far we are between the last tick and the next one. */
  draw(state: SimState, alpha: number, blink: boolean) {
    if (this.zooming) return;
    const map = this.map;
    const topLeft = map.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this.canvas, topLeft);

    const dpr = window.devicePixelRatio || 1;
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const scale = Math.max(0.7, Math.min(1.4, (map.getZoom() - 12) * 0.25 + 1));

    const groups: Record<string, [number, number][]> = { car: [], connected: [], bus: [], amb: [] };
    for (const v of state.vehicles.values()) {
      const lat = v.prevLat + (v.lat - v.prevLat) * alpha;
      const lng = v.prevLng + (v.lng - v.prevLng) * alpha;
      const p = map.latLngToContainerPoint([lat, lng]);
      // left-of-heading offset in screen space (screen y points down)
      const x = p.x - v.hy * LANE_OFFSET * scale;
      const y = p.y - v.hx * LANE_OFFSET * scale;
      const g = v.type === 'ambulance' ? 'amb' : v.type === 'bus' ? 'bus' : v.connected ? 'connected' : 'car';
      groups[g].push([x, y]);
    }

    const dots = (pts: [number, number][], r: number, fill: string) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (const [x, y] of pts) {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
    };
    ctx.lineWidth = 1;
    dots(groups.car, 2.4 * scale, '#e2e8f0');
    dots(groups.connected, 2.4 * scale, '#5eead4');
    // buses: slightly bigger amber squares
    ctx.fillStyle = '#fbbf24';
    const b = 3.2 * scale;
    for (const [x, y] of groups.bus) ctx.fillRect(x - b, y - b, b * 2, b * 2);
    // ambulances: flashing red / blue with a glow
    ctx.shadowColor = blink ? '#ef4444' : '#3b82f6';
    ctx.shadowBlur = 10;
    dots(groups.amb, 3.4 * scale, blink ? '#ef4444' : '#60a5fa');
    ctx.shadowBlur = 0;
  }
}
