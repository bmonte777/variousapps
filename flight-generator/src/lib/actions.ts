import { ANY, continentName } from './engine/aircraft.ts';
import { HAULS, type Flight } from './engine/generate.ts';
import { buildPdf } from './pdf.ts';
import { copyText, saveFile } from './platform.ts';
import { countryName, form, ui, type FlightSet } from './state.svelte.ts';
import { flightText } from './text.ts';

export const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';

function filtersFor(set: FlightSet | null): string {
  const parts: string[] = [];
  if (set) parts.push(set.route.replace('→', 'to'));
  if (set) parts.push(set.haul === 'mix' ? 'Mixed lengths' : HAULS[set.haul].label);
  if (form.majorOnly) parts.push('major airports only');
  if (form.cargo) parts.push('cargo hubs only');
  if (form.minNm || form.maxNm) parts.push(`distance ${form.minNm || 0}–${form.maxNm || 'max'} nm`);
  return parts.join('  ·  ');
}

export async function exportPdf(flights: Flight[], set: FlightSet | null) {
  try {
    const blob = buildPdf(flights, filtersFor(set), VERSION);
    const ac = [...new Set(flights.map((f) => f.aircraft))];
    const slug = (ac.length === 1 ? ac[0] : 'mixed').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
    const where = await saveFile(`flights_${slug}_${stamp}.pdf`, blob, 'application/pdf');
    if (where) ui.say(`PDF saved — ${where}`);
  } catch (e) {
    ui.say(`Couldn't create the PDF: ${(e as Error).message}`, 'warn', 6000);
  }
}

export async function copyFlights(flights: Flight[]) {
  await copyText(flights.length === 1 ? flightText(flights[0]) : flights.map((f, i) => flightText(f, i + 1)).join('\n'));
  ui.say(flights.length === 1 ? 'Flight copied' : `All ${flights.length} flights copied`);
}

/** Continue from the arrival: it becomes the next departure. */
export function nextLeg(f: Flight) {
  form.depCode = f.arr.icao;
  form.arrCode = '';
  form.lock = false;
  ui.view = 'plan';
  ui.say(`Next leg departs ${f.arr.icao} — pick a length and generate`);
}

export const regionText = (cont: string, ctry: string) => (ctry ? countryName(ctry) : cont === ANY ? 'Anywhere' : continentName(cont));
