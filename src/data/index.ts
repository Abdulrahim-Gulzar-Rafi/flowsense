// Loads the hand-authored Hyderabad road network (GeoJSON) and builds the graph.
import raw from './roads.geojson?raw';
import { buildNetwork } from '../sim/network';

export const AREA_NAME = 'Hussain Sagar, Hyderabad';
export const ACCIDENT_ROAD = 'r7'; // Tank Bund Rd: central, with an obvious detour via Necklace Rd

export const network = buildNetwork(JSON.parse(raw));
