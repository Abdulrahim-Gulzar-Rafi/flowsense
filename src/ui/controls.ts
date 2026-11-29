// Header: title, city picker and all demo controls. Buttons call back into main.ts; no sim logic here.
// On phones the controls fold into a ☰ menu (see the mobile section of main.css).
export interface ControlHandlers {
  togglePlay(): void;
  setSpeed(x: number): void;
  toggleRush(): void;
  accident(): void;
  clearAccident(): void;
  reset(): void;
  setAdaptive(on: boolean): void;
  toggleDemo(): void;
  help(): void;
  setCity(id: string): void;
}

export interface ControlState {
  paused: boolean;
  speed: number;
  rush: boolean;
  accident: boolean;
  adaptive: boolean;
  demo: boolean;
}

const LOGO = `<svg viewBox="0 0 24 24" fill="none" stroke="#06202a" stroke-width="2.4" stroke-linecap="round"><path d="M4 17c3-7 13-7 16 0"/><path d="M8 17c1.5-3 6.5-3 8 0"/><circle cx="12" cy="17" r="1.3" fill="#06202a"/></svg>`;

export class Controls {
  private b: Record<string, HTMLButtonElement> = {};
  private adaptive: HTMLInputElement;

  constructor(
    private root: HTMLElement,
    h: ControlHandlers,
    accidentRoadShort: string,
    cities: { id: string; name: string }[],
    currentCityId: string,
  ) {
    const options = cities.map((c) => `<option value="${c.id}" ${c.id === currentCityId ? 'selected' : ''}>📍 ${c.name}</option>`).join('');
    root.innerHTML = `
      <div class="brand">
        <div class="brand-logo">${LOGO}</div>
        <div>
          <div class="brand-title">Flow<span>Sense</span></div>
          <div class="brand-tag">AI for smoother, safer cities</div>
        </div>
      </div>
      <select class="city-select" data-i="city" aria-label="Choose city">${options}</select>
      <button class="btn icon menu-btn" data-b="menu" aria-label="Open controls" aria-expanded="false">☰</button>
      <div class="toolbar" data-i="toolbar">
        <div class="group">
          <button class="btn icon" data-b="play" title="Play / Pause (Space)">⏸</button>
          <div class="seg" role="group" aria-label="Simulation speed">
            <button class="btn" data-b="s1">1x</button><button class="btn" data-b="s2">2x</button><button class="btn" data-b="s4">4x</button>
          </div>
        </div>
        <div class="sep"></div>
        <div class="group">
          <button class="btn" data-b="rush" data-close title="Spawn rate ×3">🚗 Rush hour</button>
          <button class="btn danger" data-b="accident" data-close title="Capacity of ${accidentRoadShort} drops 70%">🚧 <span class="lbl-long">Accident on ${accidentRoadShort}</span><span class="lbl-short">Accident</span></button>
          <button class="btn" data-b="clear" data-close>✔ <span class="lbl-long">Clear accident</span><span class="lbl-short">Clear</span></button>
          <button class="btn" data-b="reset" data-close title="Restart the simulation">↺ Reset</button>
        </div>
        <div class="sep"></div>
        <label class="switch" title="Junctions give longer green to the busier road">
          <input type="checkbox" data-i="adaptive" checked><span class="track"></span>🚦 <span class="lbl-long">Adaptive signals</span><span class="lbl-short">Adaptive</span>
        </label>
        <div class="sep"></div>
        <button class="btn primary" data-b="demo" data-close>▶ Demo mode</button>
        <button class="btn" data-b="help" data-close>💡 <span class="lbl-long">How the AI works</span><span class="lbl-short">How AI works</span></button>
      </div>`;
    root.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((n) => (this.b[n.dataset.b!] = n));
    this.adaptive = root.querySelector<HTMLInputElement>('[data-i="adaptive"]')!;
    const city = root.querySelector<HTMLSelectElement>('[data-i="city"]')!;

    this.b.play.onclick = () => h.togglePlay();
    this.b.s1.onclick = () => h.setSpeed(1);
    this.b.s2.onclick = () => h.setSpeed(2);
    this.b.s4.onclick = () => h.setSpeed(4);
    this.b.rush.onclick = () => h.toggleRush();
    this.b.accident.onclick = () => h.accident();
    this.b.clear.onclick = () => h.clearAccident();
    this.b.reset.onclick = () => h.reset();
    this.b.demo.onclick = () => h.toggleDemo();
    this.b.help.onclick = () => h.help();
    this.adaptive.onchange = () => h.setAdaptive(this.adaptive.checked);
    city.onchange = () => h.setCity(city.value);

    // Phone menu: ☰ opens it; scenario buttons close it so the map is visible again.
    this.b.menu.onclick = (e) => { e.stopPropagation(); this.setMenu(!root.classList.contains('menu-open')); };
    root.querySelectorAll('[data-close]').forEach((n) => n.addEventListener('click', () => this.setMenu(false)));
    document.addEventListener('click', (e) => { if (!root.contains(e.target as Node)) this.setMenu(false); });
  }

  private setMenu(open: boolean) {
    this.root.classList.toggle('menu-open', open);
    this.b.menu.setAttribute('aria-expanded', String(open));
    this.b.menu.textContent = open ? '✕' : '☰';
  }

  render(s: ControlState) {
    this.b.play.textContent = s.paused ? '▶' : '⏸';
    this.b.play.classList.toggle('active', s.paused);
    for (const x of [1, 2, 4]) this.b[`s${x}`].classList.toggle('active', s.speed === x);
    this.b.rush.classList.toggle('active', s.rush);
    this.b.accident.classList.toggle('active', s.accident);
    // scenario buttons are locked while the scripted demo is running
    this.b.rush.disabled = s.demo;
    this.b.accident.disabled = s.demo || s.accident;
    this.b.clear.disabled = s.demo || !s.accident;
    this.adaptive.checked = s.adaptive;
    this.b.demo.classList.toggle('active', s.demo);
    this.b.demo.textContent = s.demo ? '■ Stop demo' : '▶ Demo mode';
  }
}
