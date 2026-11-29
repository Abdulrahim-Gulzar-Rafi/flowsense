# FlowSense — AI for smoother, safer cities

An AI-powered traffic monitoring web app that **simulates** traffic on a real map of central
Hyderabad (around Hussain Sagar). It shows congestion live, raises alerts, **predicts** jams
before they happen and **suggests reroutes** that drivers actually follow.

Built for the school theme **"AI for Better Life"**. It runs entirely in the browser: no backend, no API keys.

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

- 🗺️ **Live map** (Leaflet + OpenStreetMap, dark theme) with 14 real roads and 9 junctions around Hussain Sagar
- 🚗 **Traffic simulation**: cars, buses and ambulances drive along the roads, slow down as roads fill up, queue at signals, and keep to the **left** like in India
- 🎨 **Roads coloured by density**: green < 40%, orange 40–75%, red > 75%, with smooth colour transitions
- 🔍 **Click any road** for vehicles, density, average speed and a sparkline with the AI forecast
- 🚨 **Alerts**: a road or junction is "congested" if it stays above 75% for 5+ sim-seconds; toast + pulsing marker + log entry; auto-resolves below 60%
- 🔮 **Predicted congestion** early warnings (purple) with "in ~N min"
- 🧭 **Suggested reroutes** drawn as animated blue dashed lines with "saves ~X min"; 60% of drivers (teal dots) follow them
- 🚦 **Adaptive signals** ON/OFF toggle to compare live
- 📊 **Dashboard**: KPI tiles, city-wide density chart with dashed AI forecast, top-5 congested roads, alerts log
- 🎬 **Scenario buttons**: Rush Hour (×3), Accident on Tank Bund (−70% capacity), Clear Accident, Reset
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
| Data | Local GeoJSON (`src/data/roads.geojson`) + in-memory state |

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

**Keyboard:** `Space` = pause / play.

## 6. Architecture

```mermaid
flowchart LR
  subgraph Data
    G[roads.geojson<br/>14 roads · 9 junctions]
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
  data/       roads.geojson (hand-authored Hyderabad roads) + loader
  sim/        config, network graph, engine (tick loop), signals, demand curve, alerts, state types
  ai/         predict.ts (regression), route.ts (Dijkstra), reroute.ts (suggestions)
  map/        mapView.ts (roads/junctions/pins/reroutes), vehicleLayer.ts (canvas), sparkline, colours
  dashboard/  dashboard.ts (KPIs + alert log), charts.ts (ECharts)
  ui/         controls.ts (header), demo.ts (Demo Mode script), toasts, modal, map overlays
  styles/     main.css
  main.ts     wires everything together and runs the animation loop
tests/        predict, route and simulation tests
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

_Coordinates are hand-authored approximations of real Hyderabad roads; traffic is simulated for demonstration._
