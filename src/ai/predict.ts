// Congestion prediction with simple linear regression (least squares), no ML library.
// Idea: fit a straight line through the last N density readings and extend it into the future.

export interface Fit {
  slope: number;      // change in density per reading
  intercept: number;  // fitted value at x = 0
  r2: number;         // goodness of fit: 0 = no trend … 1 = perfect straight line
}

/** Ordinary least-squares fit of y = intercept + slope·x, where x = 0, 1, 2, … */
export function linearRegression(ys: number[]): Fit {
  const n = ys.length;
  if (n === 0) return { slope: 0, intercept: 0, r2: 0 };
  if (n === 1) return { slope: 0, intercept: ys[0], r2: 0 };

  const meanX = (n - 1) / 2;
  const meanY = ys.reduce((s, y) => s + y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let x = 0; x < n; x++) {
    sxy += (x - meanX) * (ys[x] - meanY);
    sxx += (x - meanX) ** 2;
  }
  const slope = sxy / sxx;
  const intercept = meanY - slope * meanX;

  // R² = 1 − (variation the line does not explain / total variation)
  let ssRes = 0;
  let ssTot = 0;
  for (let x = 0; x < n; x++) {
    ssRes += (ys[x] - (intercept + slope * x)) ** 2;
    ssTot += (ys[x] - meanY) ** 2;
  }
  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
  return { slope, intercept, r2 };
}

export interface Forecast {
  fit: Fit;
  now: number;        // fitted value at the latest reading
  value: number;      // forecast `stepsAhead` readings into the future
  series: number[];   // forecast for 0 … stepsAhead steps ahead (drawn as the dashed line)
}

/** Forecast `stepsAhead` readings beyond the end of `window`. Values are clamped to ≥ 0. */
export function forecastAhead(window: number[], stepsAhead: number): Forecast {
  const fit = linearRegression(window);
  const last = window.length - 1;
  const at = (x: number) => Math.max(0, fit.intercept + fit.slope * x);
  const series: number[] = [];
  for (let k = 0; k <= stepsAhead; k++) series.push(at(last + k));
  return { fit, now: at(last), value: at(last + stepsAhead), series };
}

/** Readings until the fitted line crosses `threshold` (0 if already above, Infinity if never). */
export function stepsUntil(f: Forecast, threshold: number): number {
  if (f.now >= threshold) return 0;
  if (f.fit.slope <= 0) return Infinity;
  return (threshold - f.now) / f.fit.slope;
}
