import { continentName } from './engine/aircraft.ts';
import { HAULS, type Flight } from './engine/generate.ts';
import * as U from './engine/units.ts';
import { ARC_SVG, GLOBE_SVG, PASSPORT_TEMPLATE } from './passportTemplate.ts';
import { codes, cruiseText } from './text.ts';

const PATHS: Record<string, string> = {
  NA: 'M 22 14 L 72 10 L 88 24 L 84 56 L 70 70 L 52 72 L 40 62 L 28 62 L 12 50 L 8 28 Z',
  SA: 'M 56 72 L 78 70 L 96 86 L 96 110 L 82 130 L 66 132 L 56 118 L 52 96 L 54 80 Z',
  EU: 'M 112 14 L 148 14 L 150 28 L 140 44 L 116 44 L 108 34 L 110 20 Z',
  AF: 'M 108 44 L 155 44 L 158 70 L 148 102 L 130 126 L 116 118 L 104 90 L 104 68 Z',
  AS: 'M 137 14 L 240 14 L 240 52 L 224 76 L 194 86 L 164 80 L 148 68 L 138 52 L 136 28 Z',
  OC: 'M 192 86 L 220 84 L 232 96 L 226 114 L 198 118 L 186 108 L 188 94 Z',
  AN: 'M 0 130 L 240 130 L 240 148 L 0 148 Z',
};

const worldMap = (sel: string, cls: string) =>
  `<svg class="wmap" viewBox="0 0 240 148">${Object.entries(PATHS)
    .map(([c, d]) => `<path d="${d}"${c === sel ? ` class="${cls}"` : ''} stroke-width="1.2"/>`)
    .join('')}</svg>`;

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function passportHtml(f: Flight, theme: 'day' | 'dark' | 'night', version: string): string {
  const date = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).toUpperCase().replace(/ /g, ' · ');
  const vals: Record<string, string> = {
    dep_icao: esc(f.dep.icao),
    arr_icao: esc(f.arr.icao),
    dep_name: esc(f.dep.name),
    arr_name: esc(f.arr.name),
    dep_codes: esc(codes(f.dep)),
    arr_codes: esc(codes(f.arr)),
    aircraft: esc(f.aircraft),
    dist_str: esc(`${U.nm(f.distanceNm)} · ${HAULS[f.haul].short}`),
    ete_str: esc(U.hmMin(f.eteMin)),
    date_str: esc(date),
    flight_num: esc(f.flightNo),
    dep_cont_name: esc(continentName(f.dep.continent)),
    arr_cont_name: esc(continentName(f.arr.continent)),
    cruise_str: esc(cruiseText(f)),
    fuel_str: esc(`${U.kg(f.fuelLb)}  ·  ${Math.round(f.fuelPct)}% capacity`),
    globe_svg: GLOBE_SVG,
    arc_svg: ARC_SVG,
    dep_map: worldMap(f.dep.continent, 'sel-dep'),
    arr_map: worldMap(f.arr.continent, 'sel-arr'),
    theme_attr: theme === 'day' ? '' : ` data-theme="${theme}"`,
    app_version: esc(version),
  };
  return PASSPORT_TEMPLATE.replace(/\$(\$|[a-z_]+)/g, (_, k: string) => (k === '$' ? '$' : (vals[k] ?? '')));
}
