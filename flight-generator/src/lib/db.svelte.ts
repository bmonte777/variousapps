// The airport list in use: the refreshed one from Settings if there is one, otherwise the
// list bundled with the app.
import { buildFromSources, buildIndex, decode, SOURCE_URLS, type AirportDoc, type AirportIndex } from './engine/airports.ts';
import { getText } from './platform.ts';
import { kvGet, kvSet } from './storage.ts';

class DbStore {
  idx = $state.raw<AirportIndex | null>(null);
  doc = $state.raw<Omit<AirportDoc, 'airports'> | null>(null);
  origin = $state<'bundled' | 'refreshed'>('bundled');
  error = $state('');
  refreshing = $state(false);
  progress = $state('');

  private use(doc: AirportDoc, origin: 'bundled' | 'refreshed') {
    const { airports, ...meta } = doc;
    this.idx = buildIndex(decode(doc));
    this.doc = meta;
    this.origin = origin;
    void airports;
  }

  async load() {
    try {
      const saved = await kvGet<AirportDoc>('airports');
      if (saved && saved.version === 2 && saved.airports?.length > 1000) {
        this.use(saved, 'refreshed');
        return;
      }
      const res = await fetch('./airports.json');
      this.use((await res.json()) as AirportDoc, 'bundled');
    } catch (e) {
      this.error = `Couldn't load the airport list: ${(e as Error).message}`;
    }
  }

  /** Download both databases again and rebuild the cross-checked list on this device. */
  async refresh(): Promise<string> {
    this.refreshing = true;
    try {
      this.progress = 'Downloading OurAirports airports (≈13 MB)…';
      const airports = await getText(SOURCE_URLS.airports);
      this.progress = 'Downloading OurAirports runways (≈4 MB)…';
      const runways = await getText(SOURCE_URLS.runways);
      this.progress = 'Downloading the ICAO database (≈9 MB)…';
      const icao = await getText(SOURCE_URLS.icao);
      this.progress = 'Cross-checking airports…';
      await new Promise((r) => setTimeout(r, 30));
      const doc = buildFromSources(airports, runways, icao);
      if (doc.airports.length < 1000) throw new Error('the downloaded data looks incomplete');
      await kvSet('airports', doc);
      this.use(doc, 'refreshed');
      return `${doc.airports.length.toLocaleString('en-US')} airports cross-checked`;
    } finally {
      this.refreshing = false;
      this.progress = '';
    }
  }

  async reset() {
    await kvSet('airports', undefined);
    const res = await fetch('./airports.json');
    this.use((await res.json()) as AirportDoc, 'bundled');
  }
}

export const db = new DbStore();
