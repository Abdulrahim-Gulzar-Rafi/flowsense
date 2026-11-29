// The cities FlowSense can show. Each city is a road network (GeoJSON) plus a few settings:
// how busy it is, which road the "Accident" button and the Demo Mode story focus on, and
// which extra trips the demo adds to make that road jam.
import hyderabadRaw from './hyderabad.geojson?raw';
import guntakalRaw from './guntakal.geojson?raw';
import { buildNetwork, type Network } from '../sim/network';

export interface City {
  id: string;
  name: string;
  area: string;            // shown on the map, e.g. "Hussain Sagar, Hyderabad"
  network: Network;
  demandScale: number;     // 1 = Hyderabad-level traffic; a small town has less
  demoRoad: string;        // road the Demo Mode story makes jam (it needs a good detour)
  accident: { road: string; near?: { name: string; at: [number, number] } }; // the Accident button
  demoSurge: { origins: string[]; dests: string[]; rate: number }; // extra demo trips over that road
}

export const CITIES: Record<string, City> = {
  hyderabad: {
    id: 'hyderabad',
    name: 'Hyderabad',
    area: 'Hussain Sagar, Hyderabad',
    network: buildNetwork(JSON.parse(hyderabadRaw)),
    demandScale: 1,
    demoRoad: 'r7', // Tank Bund Rd, with a parallel detour via Lower Tank Bund Rd
    accident: { road: 'r7' },
    demoSurge: { origins: ['LIB', 'LTB'], dests: ['UTB'], rate: 0.3 },
  },
  guntakal: {
    id: 'guntakal',
    name: 'Guntakal',
    area: 'Guntakal town, Andhra Pradesh',
    network: buildNetwork(JSON.parse(guntakalRaw)),
    demandScale: 1, // same traffic level as Hyderabad
    demoRoad: 'g13', // Tilak Nagar Road, with a detour via SH 400 & Guntakal Main Road
    // Dharmaram Gate Road crosses the railway here (level crossing position from OpenStreetMap)
    accident: { road: 'g5', near: { name: 'Dharmaram Gate railway crossing', at: [15.16637, 77.37416] } },
    demoSurge: { origins: ['BUS', 'PT', 'W', 'STN'], dests: ['AMB'], rate: 0.25 },
  },
};

export const DEFAULT_CITY = 'hyderabad';

/** City chosen via ?city=… in the address bar, else the last one used, else Hyderabad. */
export function currentCity(): City {
  let id = new URLSearchParams(location.search).get('city');
  if (!id) {
    try { id = localStorage.getItem('flowsense-city'); } catch { /* storage blocked */ }
  }
  return CITIES[id ?? ''] ?? CITIES[DEFAULT_CITY];
}

export function switchCity(id: string) {
  try { localStorage.setItem('flowsense-city', id); } catch { /* storage blocked */ }
  const url = new URL(location.href);
  url.searchParams.set('city', id);
  location.href = url.toString(); // reload: the simplest way to rebuild map + simulation
}

/** "Tank Bund Rd (Telugu Talli → Kavadiguda)" → "Tank Bund Rd" */
export const shortRoadName = (name: string) => name.split(' (')[0];
