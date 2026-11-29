// Alert rules.
//  • Congestion: smoothed density stays above 75% for 5+ sim-seconds → alert.
//    It resolves only when density falls below 60% (the gap prevents flickering on/off).
//  • Prediction (AI feature 1): the regression forecast says a road will cross 75% within
//    ~2 sim-minutes while it is still below 75% now → early-warning alert.
import { forecastAhead, stepsUntil } from '../ai/predict';
import { CONFIG } from './config';
import type { Network } from './network';
import type { Alert, SimState } from './state';

export function raiseAlert(state: SimState, a: Omit<Alert, 'id' | 'status' | 'startedAt' | 'resolvedAt'>): Alert {
  const alert: Alert = { ...a, id: state.nextAlertId++, status: 'active', startedAt: state.time, resolvedAt: null };
  state.alerts.push(alert);
  state.events.push({ type: 'alert', alert });
  return alert;
}

export function resolveAlert(state: SimState, alert: Alert, note?: string) {
  if (alert.status === 'resolved') return;
  alert.status = 'resolved';
  alert.resolvedAt = state.time;
  if (note) alert.note = note;
  state.events.push({ type: 'resolved', alert });
}

export const findActive = (state: SimState, kind: Alert['kind'], targetId: string) =>
  state.alerts.find((a) => a.kind === kind && a.targetId === targetId && a.status === 'active');

/** Runs every tick: congestion with a persistence timer (hysteresis 75% on / 60% off). */
export function updateCongestion(state: SimState, net: Network) {
  const check = (
    target: { aboveSince: number | null; congested: boolean },
    value: number,
    targetType: 'road' | 'junction',
    id: string,
    name: string,
  ) => {
    if (!target.congested) {
      if (value > CONFIG.congestedAbove) {
        target.aboveSince ??= state.time;
        if (state.time - target.aboveSince >= CONFIG.persistSeconds) {
          target.congested = true;
          raiseAlert(state, {
            kind: 'congestion', targetType, targetId: id, location: name,
            severity: value >= 0.9 ? 'high' : 'medium',
            message: `Congestion on ${name} (${Math.round(value * 100)}%)`,
          });
        }
      } else {
        target.aboveSince = null;
      }
    } else {
      const alert = findActive(state, 'congestion', id);
      if (alert && value >= 0.9) alert.severity = 'high';
      if (value < CONFIG.resolveBelow) {
        target.congested = false;
        target.aboveSince = null;
        if (alert) resolveAlert(state, alert);
      }
    }
  };

  for (const r of net.roadList) {
    const rs = state.roads.get(r.id)!;
    check(rs, rs.smooth, 'road', r.id, r.name);
  }
  for (const j of net.junctionList) {
    const js = state.junctions.get(j.id)!;
    check(js, js.load, 'junction', j.id, j.name);
  }
}

/** Runs every sample (2 sim-seconds): fit a line per road, forecast, raise/resolve early warnings. */
export function updatePredictions(state: SimState, net: Network) {
  const steps = CONFIG.forecastSeconds / CONFIG.sampleEvery; // 60 readings ahead = 2 sim-minutes

  for (const r of net.roadList) {
    const rs = state.roads.get(r.id)!;
    const window = rs.history.slice(-CONFIG.windowSize);
    if (window.length < 10) {
      rs.forecast = [];
      rs.forecastValue = rs.smooth;
      continue;
    }
    const f = forecastAhead(window, steps);
    rs.forecast = f.series;
    rs.forecastValue = f.value;

    const active = findActive(state, 'prediction', r.id);
    if (active) {
      if (rs.congested) resolveAlert(state, active, 'confirmed');
      else if (f.value < 0.65 && rs.smooth < CONFIG.resolveBelow) {
        resolveAlert(state, active, 'cleared');
        rs.predictionEndedAt = state.time;
      }
      continue;
    }

    // Do not immediately re-warn about a road whose warning just cleared.
    const recentlyEnded = state.time - rs.predictionEndedAt < 60;
    const trusted = window.length >= 30 && f.fit.slope > 0 && f.fit.r2 >= CONFIG.minR2;
    if (!rs.congested && !recentlyEnded && trusted && rs.smooth < CONFIG.congestedAbove && f.value > CONFIG.congestedAbove) {
      const secs = stepsUntil(f, CONFIG.congestedAbove) * CONFIG.sampleEvery;
      const mins = Math.max(1, Math.ceil(secs / 60));
      raiseAlert(state, {
        kind: 'prediction', targetType: 'road', targetId: r.id, location: r.name, severity: 'warning',
        message: `⚠ Predicted congestion on ${r.name} in ~${mins} min`,
      });
    }
  }
}
