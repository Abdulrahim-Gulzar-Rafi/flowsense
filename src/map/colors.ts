// Density → colour bands used everywhere (map, charts, popups).
export const COLORS = {
  good: '#0aac23',
  busy: '#f18a59',
  bad: '#dc3c3d',
  predict: '#9887ef',
  reroute: '#338ced',
};

export type Band = 'good' | 'busy' | 'bad';

/** green < 40%, orange 40–75%, red > 75% */
export function bandOf(density: number): Band {
  if (density > 0.75) return 'bad';
  if (density >= 0.4) return 'busy';
  return 'good';
}

export const bandColor = (d: number) => COLORS[bandOf(d)];
export const bandLabel = (d: number) => ({ good: 'Smooth', busy: 'Busy', bad: 'Congested' })[bandOf(d)];
