import { describe, expect, it } from 'vitest';
import { forecastAhead, linearRegression, stepsUntil } from '../src/ai/predict';

describe('linearRegression', () => {
  it('recovers slope and intercept of a perfect line', () => {
    const ys = [0, 1, 2, 3, 4].map((x) => 0.2 + 0.05 * x);
    const fit = linearRegression(ys);
    expect(fit.slope).toBeCloseTo(0.05, 10);
    expect(fit.intercept).toBeCloseTo(0.2, 10);
    expect(fit.r2).toBeCloseTo(1, 10);
  });

  it('gives zero slope for flat data', () => {
    const fit = linearRegression([0.5, 0.5, 0.5, 0.5]);
    expect(fit.slope).toBe(0);
    expect(fit.intercept).toBeCloseTo(0.5);
  });

  it('matches a hand-computed least-squares fit on noisy data', () => {
    // x = 0..3, y = 1, 3, 2, 5 → slope = 1.1, intercept = 1.1
    const fit = linearRegression([1, 3, 2, 5]);
    expect(fit.slope).toBeCloseTo(1.1, 10);
    expect(fit.intercept).toBeCloseTo(1.1, 10);
    expect(fit.r2).toBeGreaterThan(0.5);
    expect(fit.r2).toBeLessThan(1);
  });

  it('handles empty and single-value input', () => {
    expect(linearRegression([])).toEqual({ slope: 0, intercept: 0, r2: 0 });
    expect(linearRegression([0.3]).intercept).toBe(0.3);
  });
});

describe('forecastAhead', () => {
  it('extends a rising trend into the future', () => {
    const window = Array.from({ length: 60 }, (_, x) => 0.3 + 0.005 * x); // ends at 0.595
    const f = forecastAhead(window, 60);
    expect(f.now).toBeCloseTo(0.595, 6);
    expect(f.value).toBeCloseTo(0.895, 6);
    expect(f.series).toHaveLength(61);
    // crosses 0.75 after (0.75 − 0.595) / 0.005 = 31 readings
    expect(stepsUntil(f, 0.75)).toBeCloseTo(31, 6);
  });

  it('never forecasts negative density', () => {
    const f = forecastAhead([0.5, 0.4, 0.3, 0.2, 0.1], 20);
    expect(f.value).toBe(0);
    expect(stepsUntil(f, 0.75)).toBe(Infinity);
  });
});
