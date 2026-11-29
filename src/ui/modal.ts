// "How the AI works": a plain-language explainer to use while presenting.
import { CONFIG } from '../sim/config';

export function openAiModal(onClose?: () => void) {
  const back = document.createElement('div');
  back.className = 'modal-backdrop';
  back.innerHTML = `
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="ai-title">
      <h2 id="ai-title">How the AI works</h2>
      <p class="lead">Three small, explainable techniques, all written from scratch in TypeScript with no ML library and no internet.</p>
      <div class="ai-grid">
        <div class="ai-card">
          <div class="num" style="background:#241d45;color:#c4b5fd">1</div>
          <h3>🔮 Congestion prediction</h3>
          <p>Every ${CONFIG.sampleEvery} seconds we record how full each road is. We fit a <b>straight trend line</b> through the last ${CONFIG.windowSize} readings (linear regression, least squares) and extend it ${CONFIG.forecastSeconds / 60} minutes into the future.</p>
          <code>density ≈ a + b × time
b = Σ(x−x̄)(y−ȳ) / Σ(x−x̄)²</code>
          <p>If the line will cross <b>75%</b> while the road is still below it, we raise a purple <b>early warning</b>. We only trust the trend if it fits the data well (R² ≥ ${CONFIG.minR2}).</p>
          <div class="why">Why it helps: police and drivers get 1–2 minutes' notice <i>before</i> the jam forms.</div>
        </div>
        <div class="ai-card">
          <div class="num" style="background:#0f2a4a;color:#93c5fd">2</div>
          <h3>🧭 Smart rerouting</h3>
          <p>The city is a <b>graph</b>: junctions are nodes, roads are edges. Each edge's weight is its <b>live travel time</b>:</p>
          <code>travel time = length ÷ current speed
current speed = limit × (1 − density)</code>
          <p>We also measure how long cars <i>actually</i> took to drive each road (including signal waits, like phone GPS data) and use whichever estimate is worse.</p>
          <p>When a road turns red, <b>Dijkstra's algorithm</b> finds the fastest path around it. If it's quicker, we draw it as a blue dashed line and show the minutes saved.</p>
          <p>${Math.round(CONFIG.connectedShare * 100)}% of drivers use FlowSense (teal dots); they actually follow the reroute, so the red road eases.</p>
          <div class="why">Why it helps: traffic spreads over the whole network instead of piling onto one road.</div>
        </div>
        <div class="ai-card">
          <div class="num" style="background:#0f2e18;color:#86efac">3</div>
          <h3>🚦 Adaptive signals</h3>
          <p>A normal signal gives every road the same ${CONFIG.fixedGreen} s of green, even when nobody is waiting.</p>
          <p>Adaptive signals <b>count the vehicles waiting</b> on each approach and:</p>
          <ul>
            <li>serve the busiest road next (with a waiting-time bonus so no road is ignored)</li>
            <li>give green time in proportion to the queue: ${CONFIG.adaptiveMinGreen} s + ${CONFIG.adaptivePerVehicle} s per car, up to ${CONFIG.adaptiveMaxGreen} s</li>
          </ul>
          <p>Toggle it in the header and watch <b>"Waiting at red lights"</b>: it drops by more than half.</p>
          <div class="why">Why it helps: less idling means shorter trips, less fuel and cleaner air.</div>
        </div>
      </div>
      <div class="modal-foot">
        <span>Traffic is simulated (1 real second = ${CONFIG.ticksPerSecond * CONFIG.dt} simulated seconds). Real deployments would feed the same algorithms from cameras and sensors.</span>
        <button class="btn primary" data-close>Got it</button>
      </div>
    </div>`;
  const close = () => {
    back.remove();
    document.removeEventListener('keydown', onKey);
    onClose?.();
  };
  const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
  back.addEventListener('click', (e) => (e.target === back || (e.target as HTMLElement).closest('[data-close]')) && close());
  document.addEventListener('keydown', onKey);
  document.body.appendChild(back);
  back.querySelector<HTMLButtonElement>('[data-close]')!.focus();
}
