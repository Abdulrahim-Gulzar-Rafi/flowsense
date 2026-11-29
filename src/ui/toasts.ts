// Pop-up notifications in the top-right corner of the map.
import type { SimEvent } from '../sim/state';

const MAX = 3;
const LIFETIME = 5000;

export class Toasts {
  constructor(private root: HTMLElement) {}

  show(e: SimEvent) {
    const a = e.alert;
    let kind: string;
    let icon: string;
    let title: string;
    if (e.type === 'resolved') {
      if (a.kind === 'prediction' && a.note === 'confirmed') return; // the congestion toast follows anyway
      kind = 'resolved';
      icon = '✅';
      title = a.kind === 'incident' ? 'Accident cleared' : a.kind === 'prediction' ? 'Early warning cleared' : 'Congestion resolved';
    } else if (a.kind === 'prediction') {
      kind = 'prediction';
      icon = '🔮';
      title = 'AI early warning';
    } else if (a.kind === 'incident') {
      kind = 'incident';
      icon = '🚧';
      title = 'Incident';
    } else {
      kind = 'congestion';
      icon = '🚨';
      title = a.severity === 'high' ? 'Severe congestion' : 'Congestion alert';
    }
    const body = e.type === 'resolved' ? a.location : a.message;
    const sub = e.type === 'resolved' ? 'Density back below 60%' : a.targetType === 'junction' ? 'Junction' : 'Road segment';

    const el = document.createElement('div');
    el.className = `toast glass ${kind}`;
    el.innerHTML = `<div class="ti">${icon}</div><div><div class="tt">${title}</div><div>${body}</div><div class="ts">${e.type === 'resolved' && a.kind !== 'congestion' ? '' : sub}</div></div>`;
    this.root.prepend(el);
    while (this.root.children.length > MAX) this.root.lastElementChild!.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 400);
    }, LIFETIME);
  }

  clear() {
    this.root.innerHTML = '';
  }
}
