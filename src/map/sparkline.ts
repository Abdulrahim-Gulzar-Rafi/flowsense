// Tiny inline-SVG chart for the road popup: density history (solid) + AI forecast (dashed).
import { bandColor, COLORS } from './colors';

export function sparkline(history: number[], forecast: number[], w = Math.min(280, window.innerWidth - 80), h = 70): string {
  const hist = history.slice(-150);
  const total = hist.length + Math.max(0, forecast.length - 1);
  if (hist.length < 2) return `<svg width="${w}" height="${h}"><text x="4" y="${h / 2}" fill="#74829a" font-size="11">Collecting data…</text></svg>`;

  const max = Math.max(1, ...hist, ...forecast);
  const pad = 4;
  const x = (i: number) => pad + (i / Math.max(1, total - 1)) * (w - pad * 2);
  const y = (v: number) => h - pad - (Math.min(v, max) / max) * (h - pad * 2);
  const line = (vals: number[], offset: number) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i + offset).toFixed(1)},${y(v).toFixed(1)}`).join('');

  const last = hist[hist.length - 1];
  const fc = forecast.length > 1 ? `<path d="${line(forecast, hist.length - 1)}" fill="none" stroke="${COLORS.predict}" stroke-width="2" stroke-dasharray="4 3"/>` : '';
  const area = `${line(hist, 0)}L${x(hist.length - 1)},${h - pad}L${x(0)},${h - pad}Z`;
  return `<svg width="${w}" height="${h}" style="display:block;margin-top:.5rem">
    <line x1="${pad}" x2="${w - pad}" y1="${y(0.75)}" y2="${y(0.75)}" stroke="${COLORS.bad}" stroke-width="1" stroke-dasharray="2 3" opacity=".7"/>
    <path d="${area}" fill="${bandColor(last)}" opacity=".12"/>
    <path d="${line(hist, 0)}" fill="none" stroke="${bandColor(last)}" stroke-width="2"/>
    ${fc}
    <circle cx="${x(hist.length - 1)}" cy="${y(last)}" r="3" fill="${bandColor(last)}"/>
  </svg>`;
}
