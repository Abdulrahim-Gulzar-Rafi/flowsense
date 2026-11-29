# FlowSense — AI for smoother, safer cities

An AI-powered traffic monitoring app that **simulates** traffic on real maps of two Indian cities:
central **Hyderabad** (around Hussain Sagar) and the railway town of **Guntakal** (Andhra Pradesh). It shows congestion live, raises alerts, **predicts** jams
before they happen and **suggests reroutes** that drivers actually follow.

Built for the school theme **"AI for Better Life"**. It runs entirely in the browser (no backend, no API keys),
works on phones, and is packaged as an **Android app** for the Play Store.

---

## 1. Problem statement

Hyderabad commuters lose hours every week in traffic. Jams on roads like **Tank Bund Road**,
**Raj Bhavan Road** and **Khairatabad** build up quickly, and today's tools mostly react
*after* a road is already blocked:

- Traffic police learn about a jam only once it has formed.
- Drivers keep entering a congested road because they can't see a better option.
- Fixed-timer signals give the same green time to an empty road as to a road with a long queue.

The result: wasted time, wasted fuel, more pollution, and ambulances stuck in queues.

## 2. How AI improves life here

| AI feature | What it does | Benefit for people |
|---|---|---|
| **Congestion prediction** (linear regression) | Spots a rising trend and warns ~1–2 minutes *before* a road turns red | Police and drivers can act early, so jams are prevented, not just reported |
| **Smart rerouting** (Dijkstra on live travel times) | Finds the fastest way around a congested road and shows the minutes saved | Shorter trips; traffic spreads over the whole network |
| **Adaptive signals** | Gives longer green to the busier road and skips empty ones | 60%+ fewer vehicles idling at red lights → less fuel and cleaner air |

## 3. Features

- 📍 **Two cities**, switchable from the header:
  - **Hyderabad**: 14 roads and 9 junctions around Hussain Sagar (hand-traced)
  - **Guntakal**: 13 roads and 10 junctions (Railway Station, Bus Stand, SH 44, SH 400, Guntakal Main Road, Dharmaram Gate Road), traced from real OpenStreetMap road data, with the same traffic level as Hyderabad
- 🗺️ **Live map** (Leaflet + OpenStreetMap, dark theme)
- 📱 **Works on phones**: full-screen map, controls in a ☰ menu, dashboard in a swipe-up sheet
- 🚗 **Traffic simulation**: cars, buses and ambulances drive along the roads, slow down as roads fill up, queue at signals, and keep to the **left** like in India
- 🎨 **Roads coloured by density**: green < 40%, orange 40–75%, red > 75%, with smooth colour transitions
- 🔍 **Click any road** for vehicles, density, average speed and a sparkline with the AI forecast
- 🚨 **Alerts**: a road or junction is "congested" if it stays above 75% for 5+ sim-seconds; toast + pulsing marker + log entry; auto-resolves below 60%
- 🔮 **Predicted congestion** early warnings (purple) with "in ~N min"
- 🧭 **Suggested reroutes** drawn as animated blue dashed lines with "saves ~X min"; 60% of drivers (teal dots) follow them
- 🚦 **Adaptive signals** ON/OFF toggle to compare live
- 📊 **Dashboard**: KPI tiles, city-wide density chart with dashed AI forecast, top-5 congested roads, alerts log
- 🎬 **Scenario buttons**: Rush Hour (×3), Accident (−70% capacity on Tank Bund Rd in Hyderabad; at the Dharmaram Gate railway crossing in Guntakal), Clear Accident, Reset
- ▶️ **Demo Mode**: a scripted ~90-second story that runs everything automatically
- 💡 **"How the AI works"** explainer for presenting

## 4. Tech stack

| Part | Technology |
|---|---|
| Language | TypeScript (vanilla, no framework) |
| Build tool | Vite |
| Map | Leaflet + OpenStreetMap tiles (no API key) |
| Charts | Apache ECharts |
| Tests | Vitest |
| Android app | Capacitor (wraps the same web app; no rewrite) |
| Data | Local GeoJSON per city (`src/data/hyderabad.geojson`, `src/data/guntakal.geojson`) + in-memory state |

## 5. How to run

You need Node.js 18 or newer.

```bash
npm install
npm run dev        # opens http://localhost:5173
```

Other commands:

```bash
npm test           # unit tests (regression, Dijkstra, simulation)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
```

> The map tiles load from openstreetmap.org, so the background map needs internet.
> The simulation, roads and dashboard work offline.

### Android app (Play Store)

The `android/` folder is a Capacitor project that wraps the built web app.

One-time setup: install [Android Studio](https://developer.android.com/studio) (it brings the Android SDK).

```bash
npm run android:sync   # build the web app and copy it into android/
npm run android:open   # open the project in Android Studio
```

In Android Studio:

- **Try it:** plug in a phone (USB debugging on) or start an emulator, then press ▶ Run.
- **Build for the Play Store:** *Build → Generate Signed App Bundle / APK → Android App Bundle*, create a
  new upload key (keep the `.jks` file and its passwords safe and **never commit them**), and choose *release*.
  The `.aab` file is what you upload in the Google Play Console.

After changing the web app, run `npm run android:sync` again before rebuilding.
The app ID is `com.flowsense.traffic` (set in `capacitor.config.ts`); it can't change after the first Play Store upload.
Icons and splash screens are generated from `assets/` with `npx capacitor-assets generate --android`.

**Keyboard:** `Space` = pause / play.

## 6. Architecture

```mermaid
flowchart LR
  subgraph Data
    G[city GeoJSON files<br/>Hyderabad · Guntakal]
  end

  subgraph Simulation["Simulation (src/sim) · no DOM"]
    N[network.ts<br/>GeoJSON → graph]
    E[engine.ts<br/>tick loop: spawn → signals → move → stats]
    S[signals.ts<br/>fixed / adaptive]
    A[alerts.ts<br/>congestion + early warnings]
    ST[(SimState)]
  end

  subgraph AI["AI (src/ai)"]
    P[predict.ts<br/>linear regression]
    R[route.ts<br/>Dijkstra]
    RR[reroute.ts<br/>live travel times → suggestions]
  end

  subgraph Views["Views (read-only)"]
    M[map/<br/>Leaflet roads, pins, vehicles canvas]
    D[dashboard/<br/>KPIs + ECharts + alert log]
    U[ui/<br/>controls, toasts, modal, demo script]
  end

  G --> N --> E
  E --> S & A
  A --> P
  E --> RR --> R
  E --> ST
  ST --> M & D & U
  U -- button clicks --> E
```

**Key design rule:** the simulation never touches the page. Rendering code only *reads*
`sim.state`. That keeps the logic testable (the tests run the whole sim in Node with no browser).

### Folder structure

```
src/
  data/       hyderabad.geojson, guntakal.geojson + cities.ts (per-city settings)
  sim/        config, network graph, engine (tick loop), signals, demand curve, alerts, state types
  ai/         predict.ts (regression), route.ts (Dijkstra), reroute.ts (suggestions)
  map/        mapView.ts (roads/junctions/pins/reroutes), vehicleLayer.ts (canvas), sparkline, colours
  dashboard/  dashboard.ts (KPIs + alert log), charts.ts (ECharts)
  ui/         controls.ts (header), demo.ts (Demo Mode script), toasts, modal, map overlays
  styles/     main.css
  main.ts     wires everything together and runs the animation loop
tests/        predict, route and simulation tests (both cities)
android/      Capacitor Android project (Play Store app)
assets/       app icon and splash-screen sources
```

### How the simulation works (short version)

- **1 tick = 1 simulated second**; 10 ticks per real second at 1x (so 1 real second = 10 sim-seconds).
- Vehicles spawn at junctions (more at Ameerpet, Lakdikapul, Paradise…), pick a destination and follow a route.
- **Speed model:** `speed = speedLimit × (1 − density)`, never below 30% (heavy traffic still creeps).
- **Density** = vehicles on the road ÷ capacity. A road can't take more than its capacity, so queues spill back.
- **Demand** follows a time-of-day curve with morning and evening peaks.
- **Signals:** roads facing each other share a green phase.

## 7. Screenshots

> _Add screenshots here before submitting:_
>
> 1. `docs/screenshot-normal.png`: normal traffic
> 2. `docs/screenshot-prediction.png`: purple early warning on Tank Bund
> 3. `docs/screenshot-reroute.png`: red road + blue dashed reroute + "saves ~X min"
> 4. `docs/screenshot-modal.png`: "How the AI works"

## 8. Future scope

- **Real sensor and camera data:** replace the simulation with live counts from induction loops and CCTV at junctions.
- **YOLO vehicle detection:** run a YOLO model on traffic-camera video to count cars, buses, two-wheelers and autos per lane in real time.
- **Live APIs:** pull travel times from map providers and incidents from Hyderabad Traffic Police feeds.
- **Better prediction:** move from straight-line regression to seasonal models or LSTMs trained on weeks of history (weather, events, holidays).
- **Green corridors:** automatically turn signals green ahead of a detected ambulance.
- **City scale:** load the full OpenStreetMap road network and use A* instead of Dijkstra.
- **Citizen app:** push early warnings and reroutes to commuters' phones.

---

_Hyderabad coordinates are hand-authored approximations of real roads; Guntakal roads are traced from OpenStreetMap
(© OpenStreetMap contributors, ODbL). Smaller Guntakal roads have no name in OpenStreetMap, so they are labelled by the
neighbourhoods they connect. Traffic is simulated for demonstration._
