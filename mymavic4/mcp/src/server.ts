/**
 * MyMavic4 for Claude — MCP server. Plans DJI Mavic 4 Pro capture missions with the MyMavic4
 * engine, checks them (clearance, light, wind, splat coverage), draws a preview, saves the mission
 * pack and loads it onto the RC Pro 2 over USB. Plans also appear in the MyMavic4 Windows app.
 */
import { webcrypto } from 'node:crypto';
if (!globalThis.crypto) (globalThis as { crypto: unknown }).crypto = webcrypto;

import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as planner from '../../src/lib/planner';
import { searchPlaces, forecast } from '../../src/lib/services';
import { findController, adbTransport } from '../../src/lib/adb';
import {
  buildPack, missionKmz, detectSlots, autoAssign, upload, restore, parseKml, kmlText, parseCoords, SUBJECT_PRESETS, LocalFrame,
  DEFAULT_PANO, inMainlandPortugal, type LatLon, type CineRecipe, type Mission, type Slot,
} from '../../src/lib/engine';
import { settings, refreshSettings, type Project, type ProjectKind } from './shims/state';
import { setBusyListener, session } from './shims/session';
import { allProjects, findProject, newProject, workFor, saveProject, uploadRecords, addUploadRecords } from './store';
import { runPlan, applyPreset, setVideoShots, sunDay, hhmm, type RunFlags, type Say } from './pipeline';
import { planSummary, coverageText, missionRows, fmtMin } from './format';
import { renderPreview } from './preview';
import { paths } from './config';

const VERSION = '1.0.0';

const server = new McpServer(
  { name: 'mymavic4', version: VERSION },
  {
    instructions: [
      'MyMavic4 plans waypoint missions for a DJI Mavic 4 Pro flown with the RC Pro 2 and DJI Fly, mostly to capture photos for 3D Gaussian splats.',
      'Typical flow: plan_subject (a building/monument from coordinates or a name) → read the summary, look at the preview image, explain the flights, checks and coverage → adjust_plan if the pilot wants changes or a warning needs a decision → export_pack to save the KMZ files → load_to_controller (first without confirm to show the pairing, then with confirm=true only after the pilot says yes).',
      'If the take-off was chosen automatically, say so and ask the pilot to confirm the spot or give the real one (adjust_plan with takeoff). Heights in the KMZ are relative to that spot.',
      'Use plan_area for sites/villages/quarries (maps, orthophotos), plan_corridor for bridges/walls/rivers, plan_panorama for super-resolution panoramas.',
      'Plans are saved for the MyMavic4 Windows app too: they appear in its Projects list within a few seconds.',
      'Remind the pilot to fly T0 (loading test) first and to set the camera settings listed for each flight by hand in DJI Fly.',
    ].join('\n'),
  },
);

// ---------------------------------------------------------------- helpers

type Extra = { _meta?: { progressToken?: string | number }; sendNotification: (n: { method: 'notifications/progress'; params: { progressToken: string | number; progress: number; message?: string } }) => Promise<void> };

function sayFor(extra: Extra): Say {
  let n = 0;
  const token = extra?._meta?.progressToken;
  return (msg: string) => {
    process.stderr.write(`[mymavic4] ${msg}\n`);
    if (token !== undefined) extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: ++n, message: msg } }).catch(() => undefined);
  };
}

const text = (t: string) => ({ type: 'text' as const, text: t });
const fail = (msg: string) => ({ content: [text(msg)], isError: true });

async function run<T>(extra: Extra, fn: (say: Say) => Promise<T>): Promise<T> {
  refreshSettings();
  const say = sayFor(extra);
  setBusyListener(say);
  try { return await fn(say); } finally { setBusyListener(null); }
}

const LL = z.object({ lat: z.number().min(-90).max(90), lon: z.number().min(-180).max(180) });
const llList = (min: number) => z.array(LL).min(min);

async function resolvePlace(place?: string, lat?: number, lon?: number): Promise<{ at: LatLon; name: string }> {
  if (lat != null && lon != null) return { at: { lat, lon }, name: `${lat.toFixed(5)}, ${lon.toFixed(5)}` };
  if (!place) throw new Error('Give the place: coordinates (lat/lon), a place name, or a Google Maps link.');
  const c = parseCoords(place);
  if (c) return { at: c, name: `${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}` };
  const found = await searchPlaces(place);
  if (!found.length) throw new Error(`No place found for "${place}". Try coordinates or a fuller name.`);
  return { at: { lat: found[0].lat, lon: found[0].lon }, name: found[0].name };
}

function startProject(ref: string | undefined, kind: ProjectKind, at: LatLon | null, title: string): Project {
  if (ref) {
    const p = findProject(ref);
    if (!p) throw new Error(`No project matches "${ref}". Use list_projects to see them.`);
    p.kind = kind;
    if (at) p.origin = at;
    return p;
  }
  if (!at) throw new Error('Give the place for the new plan.');
  return newProject(title, at, kind);
}

const conditionsShape = {
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Flying day, YYYY-MM-DD (default: today, or the project\'s date).'),
  start_time: z.string().regex(/^(best|\d{2}:\d{2})$/).optional().describe('"best" (default: best light for the job — around solar noon for splats) or local time "HH:MM".'),
  sky: z.enum(['clear', 'overcast', 'forecast']).optional().describe('Light for exposure and sun checks. "forecast" (default) reads the cloud forecast for that day.'),
  temperature_c: z.number().optional().describe('Coldest temperature during the flights (shortens battery time). Default: from the forecast.'),
  wind_kmh: z.number().optional().describe('Wind at 80 m (shortens battery time). Default: from the forecast.'),
};
const advancedShape = {
  advanced: z.object({
    min_clearance_m: z.number().min(2).max(60), min_lateral_m: z.number().min(2).max(60), max_height_m: z.number().min(20).max(500),
    rth_height_m: z.number().min(20).max(500), battery_minutes: z.number().min(8).max(45), min_agl_m: z.number().min(2).max(60),
    pack_flights: z.boolean(), photo_speed_ms: z.number().min(1).max(15),
  }).partial().optional().describe('Safety and battery settings (defaults come from the app: clearance 10 m, ceiling 120 m, RTH 60 m, 26 min batteries).'),
};
const outputShape = {
  check_coverage: z.boolean().optional().describe('Subjects: run the splat coverage check (default true).'),
  fill_gaps: z.boolean().optional().describe('Subjects: add a short gap-fill flight G when coverage finds weak spots (default true).'),
  auto_fix: z.boolean().optional().describe('Apply the planner\'s one-click fixes for danger warnings (raise a flight), default true.'),
  preview: z.boolean().optional().describe('Return a satellite preview image of the flights (default true).'),
};

type Conditions = { date?: string; start_time?: string; sky?: 'clear' | 'overcast' | 'forecast'; temperature_c?: number; wind_kmh?: number };
type Advanced = { advanced?: Partial<{ min_clearance_m: number; min_lateral_m: number; max_height_m: number; rth_height_m: number; battery_minutes: number; min_agl_m: number; pack_flights: boolean; photo_speed_ms: number }> };
type Output = { check_coverage?: boolean; fill_gaps?: boolean; auto_fix?: boolean; preview?: boolean };

function applyConditions(p: Project, a: Conditions & Advanced): { flags: Pick<RunFlags, 'bestStart' | 'sky' | 'useForecast'>; given: { temp: boolean; wind: boolean } } {
  if (a.date) p.date = a.date;
  const best = !a.start_time ? !p.startTime || p.notes === 'Planned with Claude' : a.start_time === 'best';
  if (a.start_time && a.start_time !== 'best') p.startTime = a.start_time;
  const sky = a.sky ?? 'forecast';
  if (sky !== 'forecast') p.sunny = sky === 'clear';
  if (a.temperature_c != null) p.tempC = a.temperature_c;
  if (a.wind_kmh != null) p.windKmh = a.wind_kmh;
  const ad = a.advanced ?? {};
  const o = p.options;
  if (ad.min_clearance_m != null) o.minClearance = ad.min_clearance_m;
  if (ad.min_lateral_m != null) o.minLateral = ad.min_lateral_m;
  if (ad.max_height_m != null) o.maxHeight = ad.max_height_m;
  if (ad.rth_height_m != null) o.rthHeight = ad.rth_height_m;
  if (ad.battery_minutes != null) o.batteryMinutes = ad.battery_minutes;
  if (ad.min_agl_m != null) o.minAgl = ad.min_agl_m;
  if (ad.pack_flights != null) o.packFlights = ad.pack_flights;
  if (ad.photo_speed_ms != null) o.photoSpeed = ad.photo_speed_ms;
  return { flags: { bestStart: best, sky, useForecast: true }, given: { temp: a.temperature_c != null, wind: a.wind_kmh != null } };
}

async function finish(p: Project, flags: RunFlags, given: { temp: boolean; wind: boolean }, out: Output, say: Say, preface: string[] = []) {
  const r = await runPlan(p, flags, given, say);
  const w = workFor(p.id);
  const content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[] = [];
  const head = [...preface];
  if (settings.dgtUser && settings.dgtPassword) {
    if (!inMainlandPortugal(p.origin!)) head.push('LiDAR: outside mainland Portugal, so heights come from the map.');
  } else head.push('LiDAR heights are off: no DGT account found. Open MyMavic4 › Settings › LiDAR heights once (the app shares it with Claude), or add it in this extension\'s settings.');
  content.push(text([...head, ...(head.length ? [''] : []), planSummary(p, r.plan, r, w.coverage), '', `Saved for the MyMavic4 app (Projects list): ${p.title}.`].join('\n')));
  if (out.preview !== false) {
    say('Drawing the preview…');
    const pv = await renderPreview({ plan: r.plan, title: p.title, shapeLL: p.kind !== 'subject' ? p.shapeLL : undefined, shapeClosed: p.kind === 'area', coverage: w.coverage });
    content.push({ type: 'image', data: Buffer.from(pv.jpeg).toString('base64'), mimeType: 'image/jpeg' });
    if (!pv.tiles) content.push(text('(Satellite imagery did not load for the preview; flights are drawn on a plain background.)'));
  }
  return { content };
}

/** The plan for a project in this session; plans it again (same settings) when it is not in memory. */
async function ensurePlan(p: Project, say: Say) {
  const w = workFor(p.id);
  if (w.plan) return w;
  if (!p.takeoff) throw new Error('This project has no take-off yet. Use adjust_plan with a takeoff, or plan_subject again.');
  await runPlan(p, { bestStart: false, sky: p.sunny ? 'clear' : 'overcast', useForecast: true, autoFix: false, coverage: (p.kind ?? 'subject') === 'subject', fillGaps: false }, { temp: p.tempC != null, wind: p.windKmh != null }, say);
  return w;
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mission';

const PRESET_IDS = SUBJECT_PRESETS.filter((x) => x.kind === 'subject').map((x) => x.id) as [string, ...string[]];
const AREA_PRESETS = SUBJECT_PRESETS.filter((x) => x.kind === 'area').map((x) => x.id);
const CORRIDOR_PRESETS = SUBJECT_PRESETS.filter((x) => x.kind === 'corridor').map((x) => x.id);
const SHOTS = ['orbit', 'reveal', 'topDown', 'pushIn', 'pullOut', 'truck', 'crane', 'arc'] as const;
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

function circle(at: LatLon, r: number): LatLon[] {
  const fr = new LocalFrame(at);
  return Array.from({ length: 16 }, (_, i) => fr.toLL({ x: r * Math.sin((i / 16) * 2 * Math.PI), y: r * Math.cos((i / 16) * 2 * Math.PI) }));
}

function readKmlFile(file: string): ReturnType<typeof parseKml> {
  const data = new Uint8Array(fs.readFileSync(file));
  return parseKml(kmlText(data));
}

// ---------------------------------------------------------------- tools: places and projects

server.registerTool('search_place', {
  title: 'Find a place',
  description: 'Search a place by name, address, coordinates (any format) or Google Maps link. Returns candidates with coordinates.',
  inputSchema: { query: z.string().min(1) },
  annotations: { readOnlyHint: true, openWorldHint: true },
}, async ({ query }, extra) => run(extra as Extra, async () => {
  const r = await searchPlaces(query);
  if (!r.length) return { content: [text(`Nothing found for "${query}".`)] };
  return { content: [text(r.slice(0, 8).map((x, i) => `${i + 1}. ${x.name} — ${x.lat.toFixed(6)}, ${x.lon.toFixed(6)}${x.kind ? ` (${x.kind})` : ''}`).join('\n'))] };
}));

server.registerTool('list_projects', {
  title: 'List projects',
  description: 'Projects in the MyMavic4 app and the ones planned with Claude (newest first), with their place, kind and date.',
  inputSchema: {},
  annotations: { readOnlyHint: true },
}, async (_a, extra) => run(extra as Extra, async () => {
  const list = allProjects();
  const fromApp = fs.existsSync(paths.appProjects);
  if (!list.length) return { content: [text(`No projects yet.${fromApp ? '' : ' (The MyMavic4 app has not shared its project list yet — open the updated Windows app once.)'}`)] };
  return {
    content: [text([
      ...list.slice(0, 40).map((p) => `- ${p.title} — ${p.kind ?? 'subject'}${p.presetId ? ` (${p.presetId})` : ''}, ${p.date}${p.origin ? `, ${p.origin.lat.toFixed(5)}, ${p.origin.lon.toFixed(5)}` : ''}${p.takeoff ? '' : ', no take-off yet'} · id ${p.id}`),
      fromApp ? '' : '\n(Only plans made with Claude are listed: the MyMavic4 app has not shared its list yet — open the updated Windows app once.)',
    ].join('\n'))],
  };
}));

// ---------------------------------------------------------------- tools: planning

server.registerTool('plan_subject', {
  title: 'Plan a building or monument (Gaussian splat)',
  description: [
    'Plan the full capture of one building, monument, tower, statue or tree for a 3D Gaussian splat: splat rings and top cap, optional 70 mm detail ring, façade scans and cinematic video shots, a 4-point loading test, all checked for clearance against nearby buildings/trees (OpenStreetMap + DGT LiDAR in Portugal), light, wind and battery time.',
    'Give coordinates (or a name / Google Maps link). The subject outline is taken from OpenStreetMap at that point; give `outline` or `radius_m` when it is not mapped (statues, trees, ruins). Heights are measured with LiDAR when the DGT account is set.',
    'Without `takeoff`, open ground nearby is chosen automatically — tell the pilot and ask them to confirm. Returns a summary, warnings, splat coverage and a satellite preview image. Also updates an existing project when `project` is given.',
  ].join(' '),
  inputSchema: {
    place: z.string().optional().describe('Place name, address, coordinates or Google Maps link (or use lat/lon).'),
    lat: z.number().min(-90).max(90).optional(),
    lon: z.number().min(-180).max(180).optional(),
    project: z.string().optional().describe('Existing project id or title to re-plan instead of starting a new one.'),
    title: z.string().optional(),
    type: z.enum(PRESET_IDS).optional().describe(`Subject type preset: ${SUBJECT_PRESETS.filter((x) => x.kind === 'subject').map((x) => `${x.id} (${x.label})`).join(', ')}. Sets sensible capture options.`),
    outline: llList(3).optional().describe('Subject outline corners when OpenStreetMap does not have it (or has it wrong).'),
    radius_m: z.number().min(1).max(150).optional().describe('Round subject of this radius around the point (statue, tree, fountain) when there is no outline.'),
    wall_height_m: z.number().min(1).max(300).optional().describe('Override the wall height (normally from LiDAR or the map).'),
    top_height_m: z.number().min(1).max(400).optional().describe('Override the tallest part\'s height.'),
    courtyard: z.object({ lat: z.number(), lon: z.number(), radius_m: z.number().min(3).max(150) }).nullable().optional().describe('Open courtyard to fly a ring inside (null to remove).'),
    takeoff: LL.optional().describe('Where the pilot takes off. All heights are relative to this spot.'),
    takeoff_name: z.string().optional(),
    detail: z.enum(['quick', 'standard', 'high', 'maximum']).optional().describe('Quick (1 battery, 2 rings) … Maximum (5 rings and cap).'),
    camera: z.enum(['wide25', 'wide100']).optional().describe('Hasselblad 28 mm at 25 MP (best for splats, fast interval) or 100 MP.'),
    photo_format: z.enum(['jpg', 'jpg+raw', 'raw']).optional(),
    target_detail_cm: z.number().min(0.2).max(10).optional().describe('Wanted detail on the walls in cm per pixel; sets the ring distance.'),
    detail_ring_70mm: z.boolean().optional(),
    courtyard_ring: z.boolean().optional(),
    one_file: z.boolean().optional().describe('Keep the splat flight in one KMZ when it fits one battery.'),
    facades: z.union([z.enum(['auto', 'none']), z.array(z.enum(DIRS)).min(1)]).optional().describe('Façade scans: "auto" (from the type), "none", or the sides by the direction they face, e.g. ["S","W"].'),
    facade_distance_m: z.number().min(0).max(80).optional().describe('0 = automatic.'),
    video_shots: z.union([z.literal('none'), z.array(z.enum(SHOTS)).min(1)]).optional().describe('Cinematic video flights to add.'),
    test_flight: z.boolean().optional().describe('Include the 4-point loading test T0 (default true).'),
    ...conditionsShape,
    ...advancedShape,
    ...outputShape,
  },
  annotations: { readOnlyHint: false, openWorldHint: true, destructiveHint: false },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    const place = a.project && !a.place && a.lat == null ? null : await resolvePlace(a.place, a.lat, a.lon);
    const p = startProject(a.project, 'subject', place?.at ?? null, a.title ?? (place?.name && a.place && !parseCoords(a.place) ? place.name : 'New subject'));
    if (a.title) p.title = a.title;
    const preface: string[] = [];
    const relocated = !!place && !!a.project;
    if (a.outline || a.radius_m || !p.subject || relocated) {
      if (a.outline || a.radius_m) {
        const poly = a.outline ?? circle(p.origin!, a.radius_m!);
        p.subject = { name: p.title, polyLL: poly, ground: null, wallHeight: a.wall_height_m ?? Math.min(12, a.top_height_m ?? 8), topHeight: a.top_height_m ?? a.wall_height_m ?? 10, courtyard: null, tallParts: [] };
        if (a.outline) { const c = poly.reduce((s, q) => ({ lat: s.lat + q.lat / poly.length, lon: s.lon + q.lon / poly.length }), { lat: 0, lon: 0 }); p.origin = c; }
      } else {
        say('Loading the buildings around the point…');
        const { feats, error } = await planner.loadAreaSafe(p, true);
        const cands = planner.candidatesAt(p, feats, p.origin!);
        if (!cands.length) {
          return fail(error
            ? `Could not load the map outlines (${error}). Try again in a minute, or give the subject as \`outline\` (corner coordinates) or \`radius_m\`.`
            : 'No mapped building or monument outline was found at that point. Give the subject as `outline` (corner coordinates) or `radius_m` (round subject), or move the point onto the building.');
        }
        planner.subjectFromFeature(p, cands[0], feats);
        if (cands.length > 1) preface.push(`Subject picked from the map: ${cands[0].name || 'unnamed outline'} (${cands.length - 1} other outline(s) nearby: ${cands.slice(1, 4).map((c) => c.name || 'unnamed').join(', ')}). If that is the wrong one, give an outline.`);
        if (p.title === 'New subject') p.title = p.subject!.name || 'Subject';
      }
    }
    if (a.wall_height_m != null) { p.subject!.wallHeight = a.wall_height_m; p.subject!.lidar = true; }
    if (a.top_height_m != null) { p.subject!.topHeight = a.top_height_m; p.subject!.lidar = true; }
    if (a.courtyard !== undefined) p.subject!.courtyard = a.courtyard ? { centre: { lat: a.courtyard.lat, lon: a.courtyard.lon }, radius: a.courtyard.radius_m } : null;
    if (a.takeoff) p.takeoff = { pos: a.takeoff, ground: null, name: a.takeoff_name ?? p.takeoff?.name ?? 'Take-off' };
    else if (relocated) p.takeoff = null;
    if (a.type) applyPreset(p, a.type);
    else if (!p.presetId && !a.project) applyPreset(p, guessType(p));
    const o = p.options;
    if (a.detail) o.detail = a.detail;
    if (a.camera) o.cameraMode = a.camera;
    if (a.photo_format) o.photoFormat = a.photo_format;
    if (a.target_detail_cm != null) o.targetGsdMm = a.target_detail_cm * 10;
    if (a.detail_ring_70mm != null) o.teleDetail = a.detail_ring_70mm;
    if (a.courtyard_ring != null) o.courtyardRing = a.courtyard_ring;
    if (a.one_file != null) o.mergeSplat = a.one_file;
    if (a.facade_distance_m != null) o.facadeStandoff = a.facade_distance_m;
    if (a.facades === 'none') o.facadeEdges = [];
    else if (Array.isArray(a.facades)) {
      const sides = planner.outlineSides(p);
      o.facadeEdges = a.facades.map((d) => sides.find((s) => s.faces === d)?.i).filter((i): i is number => i != null);
      if (!o.facadeEdges.length) preface.push(`No outline side faces ${a.facades.join('/')}; no façade scan added.`);
    }
    if (a.video_shots) setVideoShots(p, a.video_shots as CineRecipe[] | 'none');
    o.test = a.test_flight ?? o.test ?? true;
    o.splat = true;
    const { flags, given } = applyConditions(p, a);
    return await finish(p, { ...flags, autoFix: a.auto_fix ?? true, coverage: a.check_coverage ?? true, fillGaps: a.fill_gaps ?? true }, given, a, say, preface);
  } catch (e) { return fail(`Could not plan: ${(e as Error).message}`); }
}));

function guessType(p: Project): string {
  const n = `${p.subject?.name ?? ''} ${p.title}`.toLowerCase();
  if (/castel|castle|forte|fort|alcáçova|cidadela/.test(n)) return 'castle';
  if (/igreja|church|capela|chapel|sé |catedral|cathedral|ermida|mosteiro|convento|santuário/.test(n)) return 'church';
  if (/torre|tower|farol|lighthouse/.test(n)) return 'tower';
  if (/estátua|statue|monumento|monument|padrão|cruzeiro|fonte|chafariz/.test(n)) return 'statue';
  if (/ruína|ruin|villa romana|romano|anta|dólmen|castro/.test(n)) return 'ruins';
  return 'house';
}

server.registerTool('plan_area', {
  title: 'Plan an area (map / orthophoto / 3D site)',
  description: 'Plan grid, crosshatch, oblique or spiral passes over an area (village, ruins, quarry, field), following the terrain. Give the polygon corners or a KML/KMZ file path. Take-off is chosen automatically when not given. Returns summary, checks and a preview image.',
  inputSchema: {
    place: z.string().optional(), lat: z.number().optional(), lon: z.number().optional(),
    project: z.string().optional(), title: z.string().optional(),
    polygon: llList(3).optional().describe('Area corners.'),
    kml_file: z.string().optional().describe('Path of a KML/KMZ on this PC whose first polygon is the area.'),
    type: z.enum(AREA_PRESETS.length ? AREA_PRESETS as [string, ...string[]] : ['village']).optional(),
    pattern: z.enum(['grid', 'crosshatch', 'oblique4', 'oblique5', 'spiral', 'spiral3d']).optional().describe('grid = straight down (orthophoto); crosshatch = two angled passes (3D); oblique4 = 45° from 4 sides (best 3D); oblique5 = oblique4 + straight down; spiral / spiral3d for round sites.'),
    height_agl_m: z.number().min(15).max(500).optional(),
    target_detail_cm: z.number().min(0.3).max(20).optional(),
    capture: z.enum(['stop', 'flythrough']).optional().describe('stop at each photo (safest) or timed photos while flying (2–3× faster).'),
    wind_aligned: z.boolean().optional(),
    camera: z.enum(['wide25', 'wide100']).optional(),
    photo_format: z.enum(['jpg', 'jpg+raw', 'raw']).optional(),
    takeoff: LL.optional(), takeoff_name: z.string().optional(),
    ...conditionsShape, ...advancedShape,
    auto_fix: outputShape.auto_fix, preview: outputShape.preview,
  },
  annotations: { readOnlyHint: false, openWorldHint: true },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    let shape = a.polygon;
    if (!shape && a.kml_file) shape = readKmlFile(a.kml_file).polygons[0]?.pts;
    const centre = shape ? shape.reduce((s, q) => ({ lat: s.lat + q.lat / shape!.length, lon: s.lon + q.lon / shape!.length }), { lat: 0, lon: 0 }) : null;
    const place = centre ? { at: centre, name: '' } : a.project && !a.place && a.lat == null ? null : await resolvePlace(a.place, a.lat, a.lon);
    const p = startProject(a.project, 'area', place?.at ?? null, a.title ?? 'New area');
    if (a.title) p.title = a.title;
    if (shape) { p.shapeLL = shape; p.shapes = { ...(p.shapes ?? {}), area: shape }; p.origin = centre!; }
    if (!p.shapeLL || p.shapeLL.length < 3) return fail('Give the area as `polygon` (at least three corners) or `kml_file`.');
    if (a.type) applyPreset(p, a.type);
    p.area = { ...(p.area ?? {}), ...(a.pattern ? { pattern: a.pattern } : {}), ...(a.height_agl_m ? { agl: a.height_agl_m } : {}), ...(a.target_detail_cm ? { targetGsdMm: a.target_detail_cm * 10 } : {}), ...(a.capture ? { capture: a.capture } : {}), ...(a.wind_aligned != null ? { windAware: a.wind_aligned } : {}) };
    if (a.camera) p.options.cameraMode = a.camera;
    if (a.photo_format) p.options.photoFormat = a.photo_format;
    if (a.takeoff) p.takeoff = { pos: a.takeoff, ground: null, name: a.takeoff_name ?? 'Take-off' };
    else if (shape && a.project) p.takeoff = null;
    const { flags, given } = applyConditions(p, a);
    return await finish(p, { ...flags, autoFix: a.auto_fix ?? true, coverage: false, fillGaps: false }, given, a, say);
  } catch (e) { return fail(`Could not plan: ${(e as Error).message}`); }
}));

server.registerTool('plan_corridor', {
  title: 'Plan a corridor (bridge, wall, river)',
  description: 'Plan passes along a line (bridge deck, city wall, aqueduct, river bank), optionally angled from both sides for 3D. Give the line points or a KML/KMZ path.',
  inputSchema: {
    place: z.string().optional(), lat: z.number().optional(), lon: z.number().optional(),
    project: z.string().optional(), title: z.string().optional(),
    line: llList(2).optional(), kml_file: z.string().optional(),
    type: z.enum(CORRIDOR_PRESETS.length ? CORRIDOR_PRESETS as [string, ...string[]] : ['bridge']).optional(),
    width_m: z.number().min(5).max(500).optional(), height_agl_m: z.number().min(15).max(500).optional(),
    oblique: z.boolean().optional().describe('Angled from both sides (3D model).'),
    target_detail_cm: z.number().min(0.3).max(20).optional(),
    capture: z.enum(['stop', 'flythrough']).optional(), wind_aligned: z.boolean().optional(),
    camera: z.enum(['wide25', 'wide100']).optional(), photo_format: z.enum(['jpg', 'jpg+raw', 'raw']).optional(),
    takeoff: LL.optional(), takeoff_name: z.string().optional(),
    ...conditionsShape, ...advancedShape,
    auto_fix: outputShape.auto_fix, preview: outputShape.preview,
  },
  annotations: { readOnlyHint: false, openWorldHint: true },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    let line = a.line;
    if (!line && a.kml_file) { const k = readKmlFile(a.kml_file); line = k.lines[0]?.pts ?? k.polygons[0]?.pts; }
    const centre = line ? line.reduce((s, q) => ({ lat: s.lat + q.lat / line!.length, lon: s.lon + q.lon / line!.length }), { lat: 0, lon: 0 }) : null;
    const place = centre ? { at: centre, name: '' } : a.project && !a.place && a.lat == null ? null : await resolvePlace(a.place, a.lat, a.lon);
    const p = startProject(a.project, 'corridor', place?.at ?? null, a.title ?? 'New corridor');
    if (a.title) p.title = a.title;
    if (line) { p.shapeLL = line; p.shapes = { ...(p.shapes ?? {}), corridor: line }; p.origin = centre!; }
    if (!p.shapeLL || p.shapeLL.length < 2) return fail('Give the corridor as `line` (at least two points) or `kml_file`.');
    if (a.type) applyPreset(p, a.type);
    p.corridor = { ...(p.corridor ?? {}), ...(a.width_m ? { width: a.width_m } : {}), ...(a.height_agl_m ? { agl: a.height_agl_m } : {}), ...(a.oblique != null ? { oblique: a.oblique } : {}), ...(a.target_detail_cm ? { targetGsdMm: a.target_detail_cm * 10 } : {}), ...(a.capture ? { capture: a.capture } : {}), ...(a.wind_aligned != null ? { windAware: a.wind_aligned } : {}) };
    if (a.camera) p.options.cameraMode = a.camera;
    if (a.photo_format) p.options.photoFormat = a.photo_format;
    if (a.takeoff) p.takeoff = { pos: a.takeoff, ground: null, name: a.takeoff_name ?? 'Take-off' };
    else if (line && a.project) p.takeoff = null;
    const { flags, given } = applyConditions(p, a);
    return await finish(p, { ...flags, autoFix: a.auto_fix ?? true, coverage: false, fillGaps: false }, given, a, say);
  } catch (e) { return fail(`Could not plan: ${(e as Error).message}`); }
}));

server.registerTool('plan_panorama', {
  title: 'Plan a super-resolution panorama',
  description: 'Plan a multi-row panorama with the 70 mm (medium48) or 168 mm (tele50) camera: "line" slides sideways along two points (skylines), "spot" turns on one point. The photos are stitched on the PC afterwards.',
  inputSchema: {
    project: z.string().optional(), title: z.string().optional(),
    kind: z.enum(['line', 'spot']),
    points: llList(1).max(2).describe('Spot: the hover point. Line: start and end.'),
    camera: z.enum(['medium48', 'tele50', 'wide25', 'wide100']).optional(),
    height_agl_m: z.number().min(5).max(500).optional(),
    facing_deg: z.number().min(0).max(360).optional().describe('Direction the camera faces.'),
    aim_at: LL.optional().describe('Point the camera faces (instead of facing_deg).'),
    side: z.enum(['left', 'right']).optional().describe('Line: face square to the line on this side when no facing is given.'),
    scene_distance_m: z.number().min(20).max(50000).optional(),
    top_deg: z.number().min(-90).max(30).optional(), bottom_deg: z.number().min(-90).max(30).optional(),
    span_deg: z.number().min(10).max(360).optional().describe('Spot: how far across to turn.'),
    overlap_pct: z.number().min(10).max(60).optional(),
    takeoff: LL.optional(), takeoff_name: z.string().optional(),
    ...conditionsShape, ...advancedShape,
    preview: outputShape.preview,
  },
  annotations: { readOnlyHint: false, openWorldHint: true },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    if (a.kind === 'line' && a.points.length < 2) return fail('A line panorama needs two points (start and end).');
    const pts = a.kind === 'spot' ? [a.points[0]] : a.points.slice(0, 2);
    const centre = pts.reduce((s, q) => ({ lat: s.lat + q.lat / pts.length, lon: s.lon + q.lon / pts.length }), { lat: 0, lon: 0 });
    const p = startProject(a.project, 'pano', centre, a.title ?? 'New panorama');
    if (a.title) p.title = a.title;
    p.origin = centre; p.shapeLL = pts; p.shapes = { ...(p.shapes ?? {}), pano: pts };
    let look = a.facing_deg ?? null;
    if (a.aim_at) {
      const fr = new LocalFrame(centre);
      const t = fr.toXY(a.aim_at);
      look = Math.round(((Math.atan2(t.x, t.y) * 180) / Math.PI + 360) % 360);
    }
    p.pano = { ...DEFAULT_PANO, ...(p.pano ?? {}), kind: a.kind, ...(a.camera ? { mode: a.camera } : {}), ...(a.height_agl_m ? { agl: a.height_agl_m } : {}), ...(look != null ? { look } : {}), ...(a.side ? { side: a.side } : {}), ...(a.scene_distance_m ? { sceneDistance: a.scene_distance_m } : {}), ...(a.top_deg != null ? { topPitch: a.top_deg } : {}), ...(a.bottom_deg != null ? { bottomPitch: a.bottom_deg } : {}), ...(a.span_deg ? { span: a.span_deg } : {}), ...(a.overlap_pct ? { overlap: a.overlap_pct / 100 } : {}) };
    if (a.takeoff) p.takeoff = { pos: a.takeoff, ground: null, name: a.takeoff_name ?? 'Take-off' };
    else p.takeoff = null;
    const { flags, given } = applyConditions(p, a);
    return await finish(p, { ...flags, autoFix: true, coverage: false, fillGaps: false }, given, a, say);
  } catch (e) { return fail(`Could not plan: ${(e as Error).message}`); }
}));

server.registerTool('adjust_plan', {
  title: 'Change a plan and plan again',
  description: 'Change an existing plan: move the take-off, correct the subject or an obstacle height, ignore an obstacle, raise a flight, change detail/camera/day/time, and plan again (with checks, coverage and preview). Use plan_subject with `project` for bigger changes (type, façades, video shots).',
  inputSchema: {
    project: z.string().describe('Project id or title.'),
    takeoff: LL.optional(), takeoff_name: z.string().optional(),
    wall_height_m: z.number().min(1).max(300).optional(), top_height_m: z.number().min(1).max(400).optional(),
    obstacles: z.array(z.object({ name_or_id: z.string(), height_m: z.number().min(0).max(400).nullable().describe('Real height, or null to ignore it.') })).optional().describe('Correct nearby obstacles (names/ids are listed in the plan checks).'),
    raise: z.record(z.string(), z.number().min(-50).max(100)).optional().describe('Metres to add to flights, e.g. {"S": 5}.'),
    reset_raises: z.boolean().optional(),
    detail: z.enum(['quick', 'standard', 'high', 'maximum']).optional(),
    camera: z.enum(['wide25', 'wide100', 'medium48', 'tele50']).optional(),
    photo_format: z.enum(['jpg', 'jpg+raw', 'raw']).optional(),
    target_detail_cm: z.number().min(0.2).max(20).nullable().optional(),
    ...conditionsShape, ...advancedShape, ...outputShape,
  },
  annotations: { readOnlyHint: false, openWorldHint: true },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    const p = findProject(a.project);
    if (!p) return fail(`No project matches "${a.project}".`);
    const notes: string[] = [];
    if (a.takeoff) { p.takeoff = { pos: a.takeoff, ground: null, name: a.takeoff_name ?? 'Take-off' }; workFor(p.id).takeoffAuto = false; }
    else if (a.takeoff_name && p.takeoff) p.takeoff.name = a.takeoff_name;
    if (p.subject && a.wall_height_m != null) { p.subject.wallHeight = a.wall_height_m; p.subject.lidar = true; }
    if (p.subject && a.top_height_m != null) { p.subject.topHeight = a.top_height_m; p.subject.lidar = true; }
    if (a.obstacles?.length) {
      const known = workFor(p.id).obstacles;
      for (const ob of a.obstacles) {
        const k = ob.name_or_id.toLowerCase();
        const hit = known.find((o) => o.id === ob.name_or_id) ?? known.find((o) => o.name.toLowerCase() === k) ?? known.find((o) => o.name.toLowerCase().includes(k));
        if (!hit) { notes.push(`Obstacle "${ob.name_or_id}" not found in the last plan.`); continue; }
        p.overrides[hit.id] = ob.height_m == null ? { removed: true } : { height: ob.height_m };
        notes.push(ob.height_m == null ? `Ignoring ${hit.name}.` : `${hit.name}: height set to ${ob.height_m} m.`);
      }
    }
    if (a.reset_raises) p.options.extraHeight = {};
    if (a.raise) { const eh = { ...(p.options.extraHeight ?? {}) }; for (const [k, v] of Object.entries(a.raise)) eh[k] = (eh[k] ?? 0) + v; p.options.extraHeight = eh; }
    if (a.detail) p.options.detail = a.detail;
    if (a.camera) p.options.cameraMode = a.camera;
    if (a.photo_format) p.options.photoFormat = a.photo_format;
    if (a.target_detail_cm !== undefined) p.options.targetGsdMm = a.target_detail_cm == null ? null : a.target_detail_cm * 10;
    const { flags, given } = applyConditions(p, { ...a, start_time: a.start_time ?? (p.startTime ? p.startTime : 'best') });
    return await finish(p, { ...flags, autoFix: a.auto_fix ?? true, coverage: (a.check_coverage ?? true) && (p.kind ?? 'subject') === 'subject', fillGaps: a.fill_gaps ?? true }, given, a, say, notes);
  } catch (e) { return fail(`Could not plan: ${(e as Error).message}`); }
}));

server.registerTool('check_coverage', {
  title: 'Splat coverage check',
  description: 'For a planned subject: how much of the walls and roofs is seen from enough directions for a Gaussian splat (good ≥5 directions, thin 2–4, not seen ≤1), the weak spots, and optionally a gap-fill flight G that fixes them.',
  inputSchema: { project: z.string(), fill_gaps: z.boolean().optional(), preview: z.boolean().optional() },
  annotations: { readOnlyHint: false },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    const p = findProject(a.project);
    if (!p) return fail(`No project matches "${a.project}".`);
    if ((p.kind ?? 'subject') !== 'subject') return fail('The splat coverage check is for subjects (buildings, monuments).');
    const w = await ensurePlan(p, say);
    let plan = w.plan!;
    let st = await planner.runCoverage(p, plan, w.obstacles, [], undefined, say);
    const before = st.result.good;
    let added = '';
    if (a.fill_gaps && st.result.zones.length) {
      const r = planner.fillGaps(plan, w.obstacles, st);
      if (r) {
        plan = { ...plan, missions: [...plan.missions.filter((m) => !/^G\d*$/.test(m.id)), ...r.missions], warnings: [...plan.warnings.filter((x) => !/^G\d*$/.test(x.mission ?? '')), ...r.warnings] };
        st = await planner.runCoverage(p, plan, w.obstacles, [], undefined, say);
        w.plan = plan;
        added = `Added ${r.missions.map((m) => `${m.id} (${m.wps.length} points)`).join(', ')}. Good coverage ${Math.round(before * 100)} % → ${Math.round(st.result.good * 100)} %.`;
      } else added = 'No extra viewpoints with room to fly were found for the weak spots (they may be too enclosed).';
    }
    w.coverage = st;
    const content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[] = [text([coverageText(st), added].filter(Boolean).join('\n'))];
    if (a.preview !== false) {
      const pv = await renderPreview({ plan, title: `${p.title} — coverage`, coverage: st });
      content.push({ type: 'image', data: Buffer.from(pv.jpeg).toString('base64'), mimeType: 'image/jpeg' });
    }
    return { content };
  } catch (e) { return fail(`Coverage check failed: ${(e as Error).message}`); }
}));

server.registerTool('preview_plan', {
  title: 'Preview a plan on satellite imagery',
  description: 'Draw the planned flights (all or chosen missions) over satellite imagery: subject outline, flight paths and photo points per mission, take-off, weak coverage spots, scale and north.',
  inputSchema: { project: z.string(), missions: z.array(z.string()).optional().describe('Mission ids to show, e.g. ["S","D"].') },
  annotations: { readOnlyHint: true, openWorldHint: true },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    const p = findProject(a.project);
    if (!p) return fail(`No project matches "${a.project}".`);
    const w = await ensurePlan(p, say);
    const pv = await renderPreview({ plan: w.plan!, title: p.title, missions: a.missions, shapeLL: p.kind !== 'subject' ? p.shapeLL : undefined, shapeClosed: p.kind === 'area', coverage: w.coverage });
    return { content: [{ type: 'image' as const, data: Buffer.from(pv.jpeg).toString('base64'), mimeType: 'image/jpeg' }, text(`${p.title}: ${w.plan!.missions.length} flights${pv.tiles ? '' : ' (satellite imagery did not load)'}.`)] };
  } catch (e) { return fail(`Preview failed: ${(e as Error).message}`); }
}));

// ---------------------------------------------------------------- tools: weather

server.registerTool('weather', {
  title: 'Light and weather for a place',
  description: '14-day forecast with a Gaussian-splat verdict (clear or evenly overcast, little wind) and a golden-hour video verdict per day, the hour-by-hour wind at 80 m for one day, and the sun times (splat window around solar noon, golden hours).',
  inputSchema: {
    place: z.string().optional(), lat: z.number().optional(), lon: z.number().optional(), project: z.string().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe('Day for the hourly detail (default: the project day or today).'),
  },
  annotations: { readOnlyHint: true, openWorldHint: true },
}, async (a, extra) => run(extra as Extra, async () => {
  try {
    const proj = a.project ? findProject(a.project) : null;
    const at = proj?.origin ?? (await resolvePlace(a.place, a.lat, a.lon)).at;
    const f = await forecast(at);
    const day = a.date ?? proj?.date ?? f.days[0]?.date;
    const sun = sunDay(at, day);
    const lines = ['DAYS (splat · video):'];
    for (const d of f.days) lines.push(`- ${d.date}: splat ${d.splat.verdict} (${d.splat.reason}); video ${d.video.verdict} (${d.video.reason}); midday cloud ${Math.round(d.mid.cloud)} %, wind ${Math.round(d.mid.wind)} km/h gusts ${Math.round(d.mid.gust)}, rain ${Math.round(d.mid.rainProb)} %, ${Math.round(d.mid.temp)} °C`);
    lines.push('', `SUN on ${day}: sunrise ${hhmm(sun.sunrise)}, solar noon ${hhmm(sun.noon)} (${sun.noonElevation.toFixed(0)}° high), sunset ${hhmm(sun.sunset)}; splat window ${hhmm(sun.splatWindow[0])}–${hhmm(sun.splatWindow[1])}${sun.goldenPM ? `; evening golden light ${hhmm(sun.goldenPM[0])}–${hhmm(sun.goldenPM[1])}` : ''}.`);
    const hours = f.hours.filter((h) => h.time.startsWith(day) && +h.time.slice(11, 13) >= 6 && +h.time.slice(11, 13) <= 21);
    if (hours.length) {
      lines.push('', `HOURLY ${day} (time: wind 80 m from° · gusts · cloud · rain chance · temp):`);
      for (const h of hours) lines.push(`${h.time.slice(11, 16)}: ${Math.round(h.wind80)} km/h${h.dir80 != null ? ` from ${Math.round(h.dir80)}°` : ''} · ${Math.round(h.gust)} · ${Math.round(h.cloud)} % · ${Math.round(h.rainProb)} % · ${Math.round(h.temp)} °C`);
    } else lines.push('', `The forecast does not reach ${day}.`);
    lines.push('', 'Wind guide: under 18 km/h good, 18–28 fine, 28–38 marginal (much shorter batteries), 38+ no-go. The Mavic 4 Pro holds position up to about 43 km/h.');
    return { content: [text(lines.join('\n'))] };
  } catch (e) { return fail(`Forecast failed: ${(e as Error).message}`); }
}));

// ---------------------------------------------------------------- tools: export and controller

server.registerTool('export_pack', {
  title: 'Save the mission pack',
  description: 'Write the mission pack for a planned project to a folder on this PC: one KMZ per flight for DJI Fly, Google Earth KML, GPX for CoMaps, plain-text summary with camera settings, WebODM presets and processing notes (Postshot/RealityScan), the plan JSON, and the preview image.',
  inputSchema: { project: z.string(), folder: z.string().optional().describe('Folder to write into (default: Documents\\MyMavic4 Missions\\<project>_<date>).') },
  annotations: { readOnlyHint: false, destructiveHint: false },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    const p = findProject(a.project);
    if (!p) return fail(`No project matches "${a.project}".`);
    const w = await ensurePlan(p, say);
    const plan = w.plan!;
    const pack = buildPack(plan, p.title);
    const dir = a.folder?.trim() || path.join(paths.output(), `${slug(p.title)}_${p.date}`);
    fs.mkdirSync(dir, { recursive: true });
    for (const f of pack.files) fs.writeFileSync(path.join(dir, f.name), typeof f.data === 'string' ? f.data : Buffer.from(f.data));
    try {
      const pv = await renderPreview({ plan, title: p.title, shapeLL: p.kind !== 'subject' ? p.shapeLL : undefined, shapeClosed: p.kind === 'area', coverage: w.coverage });
      fs.writeFileSync(path.join(dir, `${slug(p.title)}_preview.jpg`), pv.jpeg);
    } catch { /* preview is optional */ }
    const bad = pack.reports.filter((r) => r.problems.length);
    return {
      content: [text([
        `Saved ${pack.files.length + 1} files to: ${dir}`,
        ...pack.reports.map((r) => `- ${r.file}: ${r.waypoints} points, ${r.photos} photos, ${fmtMin(r.timing.duration)}${r.problems.length ? ` — PROBLEM: ${r.problems.join('; ')}` : ' — valid for DJI Fly'}`),
        bad.length ? '' : 'All KMZ files passed the DJI Fly format check.',
        'Next: load_to_controller (USB), or in the MyMavic4 app › Controller.',
      ].join('\n'))],
    };
  } catch (e) { return fail(`Could not save: ${(e as Error).message}`); }
}));

async function controller(say: Say) {
  const st = await findController();
  if (st.state === 'no-adb') return { error: `adb could not start: ${st.detail}` };
  if (st.state === 'none') return { error: 'No controller found over USB. Connect the RC Pro 2 with a USB-C cable, unlock its screen, and turn on USB debugging (Settings › About: tap the build number 7 times, then Developer options › USB debugging).' };
  if (st.state === 'unauthorized') return { error: 'The controller is asking for permission: on its screen tick "Always allow from this computer" and press Allow, then try again.' };
  if (!st.djiFly) return { error: `Found ${st.model} (Android ${st.android}) but DJI Fly is not installed on it.` };
  say('Reading the waypoint missions on the controller…');
  const t = adbTransport(st.serial, st.packages);
  const slots = await detectSlots(t, uploadRecords());
  return { st, t, slots };
}

server.registerTool('controller_status', {
  title: 'Controller (RC Pro 2) status',
  description: 'Check the RC Pro 2 over USB (adb): model, DJI Fly version, and the waypoint missions on it (placeholders ready to be replaced, and missions loaded before by MyMavic4).',
  inputSchema: {},
  annotations: { readOnlyHint: true },
}, async (_a, extra) => run(extra as Extra, async (say) => {
  try {
    const c = await controller(say);
    if ('error' in c) return fail(c.error!);
    const { st, slots } = c;
    const ph = slots.filter((s) => s.placeholder);
    return {
      content: [text([
        `Connected: ${st.model}, Android ${st.android}, DJI Fly ${st.packages.join(' + ')}.`,
        `${slots.length} waypoint missions on the controller; ${ph.length} are fresh placeholders (≤10 points, made in DJI Fly).`,
        ...slots.slice(0, 20).map((s) => `- ${s.uuid.slice(0, 8)} · ${s.waypoints ?? '?'} points · ${new Date(s.mtime * (s.mtime < 1e12 ? 1000 : 1)).toISOString().slice(0, 16).replace('T', ' ')}${s.placeholder ? ' · placeholder' : ''}${s.ours ? ` · holds MyMavic4 ${s.ours}` : ''}`),
      ].join('\n'))],
    };
  } catch (e) { return fail(`Controller check failed: ${(e as Error).message}`); }
}));

server.registerTool('load_to_controller', {
  title: 'Load the missions onto the RC Pro 2',
  description: 'Swap planned missions into DJI Fly placeholder missions on the RC Pro 2 over USB, backing up each placeholder and verifying every copy by size and checksum. DJI Fly only lists missions it made, so the pilot first saves one simple 2-point waypoint mission per flight in DJI Fly, in flight order. Call without confirm first to show the pairing; call again with confirm=true only after the pilot agrees.',
  inputSchema: {
    project: z.string(),
    missions: z.array(z.string()).optional().describe('Mission ids to load (default: all, in flight order).'),
    confirm: z.boolean().optional().describe('false (default): only show what would be loaded where. true: back up and load.'),
  },
  annotations: { readOnlyHint: false, destructiveHint: true },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    const p = findProject(a.project);
    if (!p) return fail(`No project matches "${a.project}".`);
    const w = await ensurePlan(p, say);
    const plan = w.plan!;
    const ids = (a.missions?.length ? a.missions : plan.missions.map((m) => m.id)).filter((id) => plan.missions.some((m) => m.id === id));
    if (!ids.length) return fail(`None of those missions are in the plan (${plan.missions.map((m) => m.id).join(', ')}).`);
    const c = await controller(say);
    if ('error' in c) return fail(c.error!);
    const { t, slots } = c;
    const { assignments, missing } = autoAssign(ids, slots);
    const pairing = assignments.map((x) => `- ${x.missionId} → placeholder ${x.slot.uuid.slice(0, 8)} (${x.slot.waypoints ?? '?'} points, ${x.slot.ours ? `held ${x.slot.ours} before` : 'fresh'})`);
    if (!a.confirm) {
      return {
        content: [text([
          `Pairing for ${p.title} (${assignments.length} of ${ids.length} missions):`,
          ...pairing,
          missing.length ? `\nMissing placeholders for: ${missing.join(', ')}. In DJI Fly, save ${missing.length} more simple 2-point waypoint mission(s) (newest last, in this order), then ask again.` : '',
          '\nNothing has been changed. Call again with confirm=true to back up these placeholders and load the missions (DJI Fly will be closed and reopened).',
        ].join('\n'))],
      };
    }
    if (!assignments.length) return fail('No placeholders to load into. Save simple waypoint missions in DJI Fly first.');
    const byId = new Map(plan.missions.map((m) => [m.id, m] as [string, Mission]));
    fs.mkdirSync(paths.backups, { recursive: true });
    const res = await upload(t, assignments, {
      build: (id, header) => missionKmz(plan, byId.get(id)!, header),
      saveBackup: async (slot: Slot, original: Uint8Array) => {
        const file = path.join(paths.backups, `${slot.uuid}_${new Date().toISOString().replace(/[:.]/g, '-')}.kmz`);
        fs.writeFileSync(file, original);
        return file;
      },
      progress: say,
    });
    addUploadRecords(res.records);
    return {
      content: [text([
        res.ok ? `Loaded and verified ${res.records.length} mission(s) on the controller:` : `Loaded ${res.records.length} mission(s); problems: ${res.errors.join('; ')}`,
        ...res.records.map((r) => `- ${r.missionId} → ${r.uuid.slice(0, 8)} ✓ (backup kept)`),
        res.restarted ? 'DJI Fly was restarted. Open the waypoint list: the placeholders now hold the missions, in the same order.' : '',
        'To undo: restore_controller (or the app › Controller › Loaded before › Restore original).',
      ].join('\n'))],
      isError: !res.ok,
    };
  } catch (e) { return fail(`Loading failed: ${(e as Error).message}`); }
}));

server.registerTool('restore_controller', {
  title: 'Restore a placeholder on the controller',
  description: 'Put back the original DJI Fly placeholder that a load replaced, from its backup. Give the placeholder id (first characters are enough) or "last" for everything in the most recent load.',
  inputSchema: { which: z.string().describe('Placeholder id (or its first characters), or "last".') },
  annotations: { readOnlyHint: false, destructiveHint: true },
}, async (a, extra) => run(extra as Extra, async (say) => {
  try {
    const recs = uploadRecords();
    if (!recs.length) return fail('No loads made with Claude are recorded on this PC (loads made in the app are restored from the app).');
    const lastAt = recs[recs.length - 1].at.slice(0, 16);
    const pick = a.which === 'last' ? recs.filter((r) => r.at.slice(0, 16) === lastAt) : [...recs].reverse().filter((r) => r.uuid.startsWith(a.which)).slice(0, 1);
    if (!pick.length) return fail(`No load found for "${a.which}".`);
    const c = await controller(say);
    if ('error' in c) return fail(c.error!);
    const done: string[] = [];
    for (const r of pick) {
      const slot = c.slots.find((s) => s.uuid === r.uuid);
      if (!slot) { done.push(`- ${r.uuid.slice(0, 8)}: no longer on the controller`); continue; }
      await restore(c.t, slot, new Uint8Array(fs.readFileSync(r.backup)));
      done.push(`- ${r.missionId} placeholder ${r.uuid.slice(0, 8)} restored`);
    }
    return { content: [text(done.join('\n'))] };
  } catch (e) { return fail(`Restore failed: ${(e as Error).message}`); }
}));

// ---------------------------------------------------------------- start

void missionRows; void session;
await server.connect(new StdioServerTransport());
process.stderr.write(`[mymavic4] MCP server ${VERSION} ready\n`);
