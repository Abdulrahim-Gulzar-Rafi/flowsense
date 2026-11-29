// Background demand: how busy the city is at each hour of the day (1.0 = normal peak level).
// Two peaks, morning (~09:00) and evening (~18:30), like a typical Hyderabad weekday.
const HOURLY = [
  0.15, 0.1, 0.08, 0.08, 0.12, 0.25, 0.45, 0.65, // 00:00 – 07:00
  0.85, 1.0, 0.9, 0.75, 0.7, 0.7, 0.72, 0.75,     // 08:00 – 15:00
  0.82, 0.92, 1.0, 0.95, 0.8, 0.6, 0.4, 0.25,     // 16:00 – 23:00
];

/** Demand multiplier for a clock time given in seconds since midnight (linear between hours). */
export function demandAt(clockSec: number): number {
  const h = ((clockSec / 3600) % 24 + 24) % 24;
  const i = Math.floor(h);
  const t = h - i;
  return HOURLY[i] * (1 - t) + HOURLY[(i + 1) % 24] * t;
}

/** "07:42:10" style label. */
export function formatClock(clockSec: number): string {
  const s = Math.floor(((clockSec % 86400) + 86400) % 86400);
  const hh = String(Math.floor(s / 3600)).padStart(2, '0');
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}
