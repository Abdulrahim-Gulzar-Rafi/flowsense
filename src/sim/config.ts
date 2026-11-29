// All tunable numbers in one place so they are easy to find and explain.
export const CONFIG = {
  dt: 1,                    // sim-seconds advanced per tick
  ticksPerSecond: 10,       // ticks per real second at 1x  → 1 real second = 10 sim-seconds
  startClock: 7.4 * 3600,   // simulated clock starts at 07:24 …
  warmupTicks: 360,         // … and runs 6 sim-minutes hidden, so the app opens at ~07:30 with traffic

  // --- vehicles & movement ---
  minGap: 6,                // metres kept to the vehicle ahead (makes visible queues)
  minSpeedFactor: 0.3,      // heavy traffic still creeps at 30% of the limit (~12 km/h), so jams can drain
  maxVehicles: 900,
  dischargeZone: 40,        // metres before a green light where queued cars pull away …
  dischargeSpeed: 6,        // … at this speed (m/s), whatever the road density

  // --- demand ---
  baseSpawnRate: 0.55,      // vehicles per sim-second at demand multiplier 1.0
  rushMultiplier: 3,        // "Rush Hour" button multiplies spawn rate x3
  accidentCapacityFactor: 0.3, // accident: capacity drops by 70% …
  accidentSpeedFactor: 0.3,    // … and vehicles crawl past the blocked lane at 30% speed

  // --- statistics, alerts & AI ---
  sampleEvery: 2,           // record a density reading every 2 sim-seconds
  windowSize: 60,           // regression window: last 60 readings (= 2 sim-minutes)
  forecastSeconds: 120,     // predict 2 sim-minutes ahead
  smoothing: 0.15,          // exponential smoothing factor for density
  congestedAbove: 0.75,
  resolveBelow: 0.6,
  persistSeconds: 5,        // must stay above 75% this long before an alert fires
  minR2: 0.35,              // only trust a trend if the line fits the data reasonably well
  connectedShare: 0.6,      // share of vehicles using FlowSense navigation (they follow reroutes)
  minRerouteSaving: 20,     // seconds; smaller savings are not worth suggesting

  // --- signals ---
  fixedGreen: 30,           // seconds of green per arm when adaptive signals are OFF
  adaptiveMinGreen: 6,
  adaptiveMaxGreen: 40,
  adaptivePerVehicle: 1.6,  // extra green seconds per vehicle waiting on that arm
} as const;
