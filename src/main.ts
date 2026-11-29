// Entry point: builds the page, creates the simulation and runs the animation loop.
//   simulation (src/sim, src/ai)  →  read-only views (src/map, src/dashboard, src/ui)
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import 'leaflet/dist/leaflet.css';
import './styles/main.css';

import { CITIES, currentCity, shortRoadName, switchCity } from './data/cities';
import { Dashboard } from './dashboard/dashboard';
import { MapView } from './map/mapView';
import { VehicleLayer } from './map/vehicleLayer';
import { CONFIG } from './sim/config';
import { Simulation } from './sim/engine';
import { Controls } from './ui/controls';
import { DemoMode } from './ui/demo';
import { openAiModal } from './ui/modal';
import { Overlays } from './ui/overlays';
import { Toasts } from './ui/toasts';

const city = currentCity();
document.title = `FlowSense · ${city.name}`;

// ---------------------------------------------------------------- page skeleton
const app = document.getElementById('app')!;
app.innerHTML = `
  <header class="header" id="header"></header>
  <main class="main">
    <section class="map-wrap" id="mapWrap"><div id="map"></div><div class="overlay toasts" id="toasts"></div></section>
    <aside class="sidebar" id="sidebar"></aside>
  </main>`;

// ---------------------------------------------------------------- core objects
const sim = new Simulation(city.network, 7, city.demandScale);
const mapView = new MapView(document.getElementById('map')!, city.network, sim);
const vehicles = new VehicleLayer(mapView.map);
const dashboard = new Dashboard(document.getElementById('sidebar')!, sim);
const overlays = new Overlays(document.getElementById('mapWrap')!, sim, city.area);
const toasts = new Toasts(document.getElementById('toasts')!);
const demo = new DemoMode(sim, city, (text, step, total) => overlays.setCaption(text, step, total));

let paused = false;
let speed = 1;

const controls = new Controls(
  document.getElementById('header')!,
  {
    togglePlay: () => { paused = !paused; refreshControls(); },
    setSpeed: (x) => { speed = x; refreshControls(); },
    toggleRush: () => { sim.setRush(!sim.state.rush); refreshControls(); },
    accident: () => { sim.triggerAccident(city.accident.road, city.accident.near); refreshControls(); },
    clearAccident: () => { sim.clearAccident(); refreshControls(); },
    reset: () => { demo.stop(); resetViews(); sim.reset(); refreshControls(); },
    setAdaptive: (on) => { sim.setAdaptiveSignals(on); refreshControls(); },
    toggleDemo: () => {
      if (demo.running) demo.stop();
      else {
        resetViews();
        speed = 1;
        paused = false;
        demo.start();
      }
      refreshControls();
    },
    help: () => openAiModal(),
    setCity: (id) => switchCity(id),
  },
  shortRoadName(city.network.roads.get(city.accident.road)!.name),
  Object.values(CITIES).map((c) => ({ id: c.id, name: c.name })),
  city.id,
);

function refreshControls() {
  controls.render({
    paused, speed, rush: sim.state.rush, accident: !!sim.state.accidentRoad,
    adaptive: sim.state.adaptiveSignals, demo: demo.running,
  });
}

function resetViews() {
  toasts.clear();
  mapView.reset();
}

document.addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || document.querySelector('.modal-backdrop')) return;
  if (e.code === 'Space') { e.preventDefault(); paused = !paused; refreshControls(); }
});

// ---------------------------------------------------------------- main loop
// Fixed-timestep simulation (10 ticks/s × speed), rendering every animation frame.
let acc = 0;
let last = performance.now();
let lastFast = 0;
let lastSlow = 0;
let wasDemo = false;

function frame(now: number) {
  const dt = Math.min(0.25, (now - last) / 1000); // clamp: a background tab must not run 1000 ticks at once
  last = now;

  if (!paused) {
    acc += dt * CONFIG.ticksPerSecond * speed;
    let n = 0;
    while (acc >= 1 && n++ < 40) {
      sim.step();
      demo.update();
      acc -= 1;
    }
  }

  // new alerts → toasts
  for (const e of sim.state.events) toasts.show(e);
  sim.state.events.length = 0;

  vehicles.draw(sim.state, paused ? 1 : Math.min(1, acc), Math.floor(now / 250) % 2 === 0);

  if (now - lastFast > 250) {
    lastFast = now;
    mapView.update();
    dashboard.updateKpis();
    overlays.update(paused, speed);
    if (wasDemo !== demo.running) { wasDemo = demo.running; refreshControls(); }
  }
  if (now - lastSlow > 500) {
    lastSlow = now;
    dashboard.updateCharts();
  }
  requestAnimationFrame(frame);
}

refreshControls();
requestAnimationFrame(frame);
