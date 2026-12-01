import { describe, expect, it } from 'vitest';
import { type OsmElement, LocalFrame, parseCoords, lightDay, sunBehindCameraBearing, summarise, parseHours, splatVerdict, parseOverpass, toObstacles, subjectCandidates, estimateHeight, decodeTerrainRgb, tileFor } from '../src/lib/engine';

describe('coordinates', () => {
  it.each([
    ['39.198293, -7.658732', 39.198293, -7.658732],
    ['39°11\'53.9"N 7°39\'31.4"W', 39.19831, -7.65872],
    ['N 39° 11.898\' W 7° 39.524\'', 39.1983, -7.65873],
    ['https://www.google.com/maps/place/X/@39.199,-7.6587,17z/data=!3d39.19901!4d-7.65870', 39.19901, -7.6587],
    ['geo:39.2,-7.66', 39.2, -7.66],
    ['https://www.openstreetmap.org/#map=18/39.19901/-7.65870', 39.19901, -7.6587],
  ])('%s', (s, lat, lon) => {
    const p = parseCoords(s)!;
    expect(p.lat).toBeCloseTo(lat, 4);
    expect(p.lon).toBeCloseTo(lon, 4);
  });
  it('rejects a place name', () => expect(parseCoords('Castelo de Alter do Chão')).toBeNull());
});

describe('sun', () => {
  it('matches the December light at Alter do Chão', () => {
    const d = lightDay(new Date('2026-12-14T12:00:00Z'), 39.19901, -7.6587);
    expect(d.noonElevation).toBeCloseTo(27.6, 0);
    expect(d.goldenPM).not.toBeNull();
    const b = sunBehindCameraBearing(d)!;
    expect(b).toBeGreaterThan(225);
    expect(b).toBeLessThan(240);
  });
});

describe('weather verdicts', () => {
  it('rejects patchy cloud and accepts clear calm or even overcast', () => {
    expect(splatVerdict({ cloud: 45, cloudSpread: 30, wind: 5, gust: 12, rainProb: 0, temp: 12 }).verdict).toBe('no');
    expect(splatVerdict({ cloud: 2, cloudSpread: 3, wind: 4, gust: 12, rainProb: 0, temp: 12 }).verdict).toBe('good');
    expect(splatVerdict({ cloud: 96, cloudSpread: 4, wind: 4, gust: 12, rainProb: 5, temp: 12 }).verdict).toBe('best');
  });
  it('summarises an Open-Meteo hourly block', () => {
    const time = Array.from({ length: 24 }, (_, h) => `2026-12-14T${String(h).padStart(2, '0')}:00`);
    const z = (v: number) => time.map(() => v);
    const days = summarise(parseHours({ hourly: { time, cloud_cover: z(0), wind_speed_10m: z(3), wind_gusts_10m: z(10), wind_speed_80m: z(4), precipitation_probability: z(0), precipitation: z(0), temperature_2m: z(14), cloud_cover_low: z(0) } }));
    expect(days[0].splat.verdict).toBe('good');
    expect(days[0].video.verdict).toBe('best');
  });
});

describe('OpenStreetMap', () => {
  const frame = new LocalFrame({ lat: 39.19901, lon: -7.6587 });
  const json: { elements: OsmElement[] } = {
    elements: [
      { type: 'way', id: 1, tags: { historic: 'castle', name: 'Castelo' }, geometry: [{ lat: 39.1989, lon: -7.6589 }, { lat: 39.1992, lon: -7.6589 }, { lat: 39.1992, lon: -7.6584 }, { lat: 39.1989, lon: -7.6584 }, { lat: 39.1989, lon: -7.6589 }] },
      { type: 'way', id: 2, tags: { building: 'church', name: 'Igreja' }, geometry: [{ lat: 39.1982, lon: -7.6583 }, { lat: 39.1984, lon: -7.6583 }, { lat: 39.1984, lon: -7.658 }, { lat: 39.1982, lon: -7.6583 }] },
      { type: 'way', id: 3, tags: { building: 'yes', 'building:levels': '3' }, geometry: [{ lat: 39.1995, lon: -7.659 }, { lat: 39.1996, lon: -7.659 }, { lat: 39.1996, lon: -7.6589 }, { lat: 39.1995, lon: -7.659 }] },
      { type: 'node', id: 4, lat: 39.1993, lon: -7.6586, tags: { natural: 'tree' } },
    ],
  };
  const feats = parseOverpass(json, frame);
  it('finds the subject at a tapped point', () => {
    expect(subjectCandidates(feats, { x: 0, y: 0 })[0].name).toBe('Castelo');
  });
  it('turns features into obstacles with honest height estimates', () => {
    const obs = toObstacles(feats, 272);
    expect(obs.find((o) => o.name === 'Igreja')!.kind).toBe('church');
    expect(obs.find((o) => o.kind === 'tree')!.radius).toBe(4);
    expect(estimateHeight({ building: 'yes', height: '23 m' })).toEqual({ height: 23, estimated: false, kind: 'building' });
    expect(estimateHeight({ building: 'yes', 'building:levels': '3' }).height).toBeCloseTo(10.5);
    expect(obs.some((o) => o.name === 'Castelo')).toBe(false); // the castle outline itself is the subject, not an obstacle
  });
});

describe('terrain', () => {
  it('decodes terrain-rgb and finds the tile pixel', () => {
    expect(decodeTerrainRgb(1, 134, 160)).toBeCloseTo(0, 0);
    const t = tileFor({ lat: 39.19901, lon: -7.6587 }, 14);
    expect(t.z).toBe(14);
    expect(t.px).toBeGreaterThanOrEqual(0);
    expect(t.px).toBeLessThan(512);
  });
});
