/** Flat map imagery for the Plan page (all raster, so they can be swapped under the planning layers). */
import type { Basemap } from './state.svelte';
import { httpBytes } from './platform';

export interface BasemapDef {
  label: string;
  note: string;
  tiles: (key: string) => string[];
  tileSize: number;
  maxzoom: number;
  minzoom?: number;
  attribution: string;
  needsMaptiler?: boolean;
  /** Draw Esri imagery underneath (for sources that only exist at close zoom). */
  underlay?: boolean;
}

const EPSG3857 = encodeURIComponent('http://www.opengis.net/def/crs/EPSG/0/3857');

/** DGT OrtoSat 2023 (30 cm, Pléiades Neo) through DGT's OGC API – Maps, for one Web Mercator box. */
export function dgtMapUrl(bbox3857: string, size = 512): string {
  return `https://ogcapi.dgterritorio.gov.pt/collections/ortos-rgb/map?bbox=${bbox3857}&bbox-crs=${EPSG3857}&crs=${EPSG3857}&width=${size}&height=${size}&transparent=false&f=png`;
}

export const BASEMAPS: Record<Basemap, BasemapDef> = {
  esri: {
    label: 'Esri satellite',
    note: 'Sharp imagery almost everywhere; no key needed.',
    tiles: () => ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
    tileSize: 256, maxzoom: 19,
    attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, GIS User Community',
  },
  dgt: {
    label: 'DGT OrtoSat 2023 (Portugal)',
    note: '30 cm, cloud-free, all of mainland Portugal (2023). Shows from street level zoom.',
    tiles: () => ['mm4dgt://{bbox-epsg-3857}'],
    tileSize: 512, maxzoom: 20, minzoom: 12, underlay: true,
    attribution: 'OrtoSat 2023 © Direção-Geral do Território',
  },
  maptiler: {
    label: 'MapTiler satellite',
    note: 'Needs your MapTiler key.',
    tiles: (key) => [`https://api.maptiler.com/tiles/satellite-v2/{z}/{x}/{y}.jpg?key=${encodeURIComponent(key)}`],
    tileSize: 512, maxzoom: 20, needsMaptiler: true,
    attribution: '© MapTiler © OpenStreetMap contributors',
  },
  osm: {
    label: 'OpenStreetMap (streets)',
    note: 'Street map, no imagery.',
    tiles: () => ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
    tileSize: 256, maxzoom: 19,
    attribution: '© OpenStreetMap contributors',
  },
};

/** Place names and roads drawn over imagery (Esri reference layers, transparent). */
export const LABEL_TILES = [
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}',
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
];

let registered = false;
/** MapLibre protocol for DGT tiles: fetched through the app (no browser cross-site limits). */
export async function registerProtocols(maplibregl: typeof import('maplibre-gl')) {
  if (registered) return;
  registered = true;
  maplibregl.addProtocol('mm4dgt', async (params) => {
    const bbox = params.url.replace(/^mm4dgt:\/\//, '');
    const bytes = await httpBytes(dgtMapUrl(bbox));
    if (bytes.length < 100 || bytes[0] === 0x3c /* '<' = XML/HTML error */) throw new Error('DGT returned no image');
    return { data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) };
  });
}
