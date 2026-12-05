/**
 * DJI Fly waypoint KMZ writer and reader.
 *
 * Format copied from missions DJI Fly itself wrote for the Mavic 4 Pro (Nov 2026):
 *  - KMZ = uncompressed ZIP with wpmz/template.kml (mission settings only) and wpmz/waylines.wpml (waypoints)
 *  - namespace http://www.uav.com/wpmz/1.0.2, droneEnumValue 68 / sub 0, no payloadInfo
 *  - coordinates lon (9 dp), lat (8 dp); heights relative to take-off
 *  - one reachPoint action group per waypoint: gimbalRotate → hover → takePhoto (photo missions)
 *  - actionGroupId and actionId unique across the whole file (reusing them hides the waypoint list)
 *  - heading: smoothTransition with a per-point angle; distance and duration as integers
 * A header (drone enum, namespace version, payloadInfo) can be copied from a real dummy mission.
 */
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate';
import { MAVIC4PRO } from './drone';
import type { LocalFrame } from './geo';
import type { Mission, Waypoint } from './types';
import type { MissionTiming } from './timing';

export interface WpmlHeader {
  ns: string;
  droneInfo: string;
  payloadInfo?: string | null;
}

export const DEFAULT_HEADER: WpmlHeader = {
  ns: MAVIC4PRO.wpml.ns,
  droneInfo: `<wpml:droneInfo>
        <wpml:droneEnumValue>${MAVIC4PRO.wpml.droneEnum}</wpml:droneEnumValue>
        <wpml:droneSubEnumValue>${MAVIC4PRO.wpml.droneSubEnum}</wpml:droneSubEnumValue>
      </wpml:droneInfo>`,
  payloadInfo: null,
};

/** Python-style %g for the numbers DJI Fly expects ("34", "-32", "34.5"). */
export function g(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(parseFloat(n.toFixed(6)));
}

function missionConfig(m: Mission, h: WpmlHeader): string {
  return `    <wpml:missionConfig>
      <wpml:flyToWaylineMode>safely</wpml:flyToWaylineMode>
      <wpml:finishAction>${m.finish}</wpml:finishAction>
      <wpml:exitOnRCLost>executeLostAction</wpml:exitOnRCLost>
      <wpml:executeRCLostAction>goBack</wpml:executeRCLostAction>
      <wpml:globalTransitionalSpeed>${g(m.speed)}</wpml:globalTransitionalSpeed>
      ${h.droneInfo}${h.payloadInfo ? `\n      ${h.payloadInfo}` : ''}
    </wpml:missionConfig>`;
}

function action(id: number, func: string, params: [string, string | number][]): string {
  const inner = params.map(([k, v]) => `\n              <wpml:${k}>${v}</wpml:${k}>`).join('');
  return `
          <wpml:action>
            <wpml:actionId>${id}</wpml:actionId>
            <wpml:actionActuatorFunc>${func}</wpml:actionActuatorFunc>
            <wpml:actionActuatorFuncParam>${inner}
            </wpml:actionActuatorFuncParam>
          </wpml:action>`;
}

function gimbal(id: number, pitch: number): string {
  return action(id, 'gimbalRotate', [
    ['gimbalHeadingYawBase', 'aircraft'], ['gimbalRotateMode', 'absoluteAngle'],
    ['gimbalPitchRotateEnable', 1], ['gimbalPitchRotateAngle', g(pitch)], ['gimbalRollRotateEnable', 0],
    ['gimbalRollRotateAngle', 0], ['gimbalYawRotateEnable', 0], ['gimbalYawRotateAngle', 0],
    ['gimbalRotateTimeEnable', 0], ['gimbalRotateTime', 0], ['payloadPositionIndex', 0],
  ]);
}

function group(gid: number, start: number, end: number, actions: string): string {
  return `
        <wpml:actionGroup>
          <wpml:actionGroupId>${gid}</wpml:actionGroupId>
          <wpml:actionGroupStartIndex>${start}</wpml:actionGroupStartIndex>
          <wpml:actionGroupEndIndex>${end}</wpml:actionGroupEndIndex>
          <wpml:actionGroupMode>parallel</wpml:actionGroupMode>
          <wpml:actionTrigger>
            <wpml:actionTriggerType>reachPoint</wpml:actionTriggerType>
          </wpml:actionTrigger>${actions}
        </wpml:actionGroup>`;
}

/** Fly-through: is waypoint i in the middle of a straight pass (same tag and heading as both neighbours)? */
function midPass(m: Mission, i: number): boolean {
  const w = m.wps[i], a = m.wps[i - 1], b = m.wps[i + 1];
  if (!a || !b) return false;
  const same = (p: Waypoint) => p.tag === w.tag && Math.abs(((p.head - w.head + 540) % 360) - 180) < 3 && p.pitch === w.pitch;
  return same(a) && same(b);
}

function placemark(i: number, n: number, w: Waypoint, next: Waypoint | undefined, m: Mission, frame: LocalFrame, ids: { a: number; g: number }): string {
  const ll = frame.toLL(w);
  const video = m.kind === 'video';
  const fly = !video && m.capture === 'flythrough';
  const pass = (video && i > 0 && i < n - 1) || (fly && midPass(m, i));
  const turn = pass ? 'toPointAndPassWithContinuityCurvature' : 'toPointAndStopWithContinuityCurvature';
  const prev = m.wps[i - 1];
  let acts = '';
  if (!video && w.shots?.length) {
    // Panorama stop: one row per gimbal angle, in order.
    for (const p of w.shots) {
      acts += gimbal(ids.a++, p);
      acts += action(ids.a++, 'hover', [['hoverTime', 1]]);
      acts += action(ids.a++, 'takePhoto', [['payloadPositionIndex', 0], ['useGlobalPayloadLensIndex', 0]]);
    }
  } else if (fly && w.act === 'photo') {
    if (!prev || prev.pitch !== w.pitch || !pass) acts += gimbal(ids.a++, w.pitch);
    acts += action(ids.a++, 'takePhoto', [['payloadPositionIndex', 0], ['useGlobalPayloadLensIndex', 0]]);
  } else {
    acts = gimbal(ids.a++, w.pitch);
    if (!video) {
      if (w.act === 'photo') {
        acts += action(ids.a++, 'hover', [['hoverTime', 1]]);
        acts += action(ids.a++, 'takePhoto', [['payloadPositionIndex', 0], ['useGlobalPayloadLensIndex', 0]]);
      }
    } else if (i === 0) {
      acts += action(ids.a++, 'startRecord', [['payloadPositionIndex', 0], ['useGlobalPayloadLensIndex', 0]]);
    } else if (i === n - 1) {
      acts += action(ids.a++, 'stopRecord', [['payloadPositionIndex', 0]]);
    }
  }
  let groups = group(ids.g++, i, i, acts);
  if (video && next && next.pitch !== w.pitch) {
    groups += group(ids.g++, i, i + 1, action(ids.a++, 'gimbalEvenlyRotate', [
      ['gimbalPitchRotateAngle', g(next.pitch)], ['gimbalRollRotateAngle', 0], ['payloadPositionIndex', 0],
    ]));
  }
  return `      <Placemark>
        <Point>
          <coordinates>
            ${ll.lon.toFixed(9)},${ll.lat.toFixed(8)}
          </coordinates>
        </Point>
        <wpml:index>${i}</wpml:index>
        <wpml:executeHeight>${g(w.h)}</wpml:executeHeight>
        <wpml:waypointSpeed>${g(m.speed)}</wpml:waypointSpeed>
        <wpml:waypointHeadingParam>
          <wpml:waypointHeadingMode>smoothTransition</wpml:waypointHeadingMode>
          <wpml:waypointHeadingAngle>${w.head.toFixed(1)}</wpml:waypointHeadingAngle>
          <wpml:waypointPoiPoint>0.000000,0.000000,0.000000</wpml:waypointPoiPoint>
          <wpml:waypointHeadingAngleEnable>1</wpml:waypointHeadingAngleEnable>
          <wpml:waypointHeadingPathMode>followBadArc</wpml:waypointHeadingPathMode>
          <wpml:waypointHeadingPoiIndex>0</wpml:waypointHeadingPoiIndex>
        </wpml:waypointHeadingParam>
        <wpml:waypointTurnParam>
          <wpml:waypointTurnMode>${turn}</wpml:waypointTurnMode>
          <wpml:waypointTurnDampingDist>0</wpml:waypointTurnDampingDist>
        </wpml:waypointTurnParam>
        <wpml:useStraightLine>0</wpml:useStraightLine>${groups}
        <wpml:waypointGimbalHeadingParam>
          <wpml:waypointGimbalPitchAngle>0</wpml:waypointGimbalPitchAngle>
          <wpml:waypointGimbalYawAngle>0</wpml:waypointGimbalYawAngle>
        </wpml:waypointGimbalHeadingParam>
      </Placemark>`;
}

export interface WpmlFiles { template: string; waylines: string }

export function buildWpml(m: Mission, frame: LocalFrame, timing: MissionTiming, header: WpmlHeader = DEFAULT_HEADER, now = Date.now()): WpmlFiles {
  if (m.wps.length < 2) throw new Error(`${m.id}: DJI Fly needs at least 2 waypoints`);
  if (m.wps.length > MAVIC4PRO.maxWaypoints) throw new Error(`${m.id}: ${m.wps.length} waypoints — DJI Fly allows ${MAVIC4PRO.maxWaypoints}`);
  const ids = { a: 1, g: 1 };
  const pms = m.wps.map((w, i) => placemark(i, m.wps.length, w, m.wps[i + 1], m, frame, ids));
  const head = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2" xmlns:wpml="${header.ns}">\n  <Document>\n`;
  const template = head +
    `    <wpml:author>fly</wpml:author>\n    <wpml:createTime>${now}</wpml:createTime>\n    <wpml:updateTime>${now}</wpml:updateTime>\n` +
    missionConfig(m, header) + '\n  </Document>\n</kml>\n';
  const waylines = head + missionConfig(m, header) + `
    <Folder>
      <wpml:templateId>0</wpml:templateId>
      <wpml:executeHeightMode>relativeToStartPoint</wpml:executeHeightMode>
      <wpml:waylineId>0</wpml:waylineId>
      <wpml:distance>${timing.distance}</wpml:distance>
      <wpml:duration>${timing.duration}</wpml:duration>
      <wpml:autoFlightSpeed>${g(m.speed)}</wpml:autoFlightSpeed>
` + pms.join('\n') + '\n    </Folder>\n  </Document>\n</kml>\n';
  return { template, waylines };
}

const DOS_1980 = new Date(1980, 0, 1, 0, 0, 0);

/** Uncompressed ZIP, no directory entries, 1980 timestamps — like the KMZ files DJI Fly accepts. */
export function packKmz(f: WpmlFiles): Uint8Array {
  return zipSync({
    'wpmz/template.kml': [strToU8(f.template), { level: 0, mtime: DOS_1980 }],
    'wpmz/waylines.wpml': [strToU8(f.waylines), { level: 0, mtime: DOS_1980 }],
  });
}

const tag = (xml: string, name: string) => xml.match(new RegExp(`<wpml:${name}>([^<]*)</wpml:${name}>`))?.[1] ?? null;

/** Read the header out of a mission DJI Fly wrote (a dummy copied off the controller). */
export function headerFromKmz(kmz: Uint8Array): WpmlHeader {
  const files = unzipSync(kmz);
  const name = Object.keys(files).find((n) => n.endsWith('template.kml')) ?? Object.keys(files).find((n) => n.endsWith('waylines.wpml'));
  if (!name) throw new Error('Not a DJI waypoint KMZ (no template.kml or waylines.wpml inside).');
  const xml = strFromU8(files[name]);
  const ns = xml.match(/xmlns:wpml="([^"]+)"/)?.[1] ?? DEFAULT_HEADER.ns;
  const droneInfo = xml.match(/<wpml:droneInfo>[\s\S]*?<\/wpml:droneInfo>/)?.[0] ?? DEFAULT_HEADER.droneInfo;
  const payloadInfo = xml.match(/<wpml:payloadInfo>[\s\S]*?<\/wpml:payloadInfo>/)?.[0] ?? null;
  return { ns, droneInfo, payloadInfo };
}

export interface ParsedWaypoint {
  lon: number; lat: number; index: number; h: number; speed: number; head: number;
  turn: string; actions: { group: number; start: number; end: number; funcs: { id: number; func: string; params: Record<string, string> }[] }[];
}
export interface ParsedKmz {
  ns: string; droneEnum: string | null; finish: string | null; heightMode: string | null;
  distance: number; duration: number; waypoints: ParsedWaypoint[]; stored: boolean;
}

/** Parse a DJI waypoint KMZ (ours or DJI Fly's) for checks, previews and import. */
export function parseKmz(kmz: Uint8Array): ParsedKmz {
  const files = unzipSync(kmz);
  const wlName = Object.keys(files).find((n) => n.endsWith('waylines.wpml'));
  if (!wlName) throw new Error('No waylines.wpml in this KMZ.');
  const xml = strFromU8(files[wlName]);
  // Local-header byte 8 is the compression method (0 = stored).
  const stored = kmz[8] === 0 && kmz[9] === 0;
  const waypoints: ParsedWaypoint[] = [];
  for (const pm of xml.match(/<Placemark>[\s\S]*?<\/Placemark>/g) ?? []) {
    const [lon, lat] = (pm.match(/<coordinates>\s*([^<]+?)\s*<\/coordinates>/)?.[1] ?? '0,0').split(',').map(Number);
    const actions: ParsedWaypoint['actions'] = [];
    for (const ag of pm.match(/<wpml:actionGroup>[\s\S]*?<\/wpml:actionGroup>/g) ?? []) {
      const funcs = (ag.match(/<wpml:action>[\s\S]*?<\/wpml:action>/g) ?? []).map((a) => {
        const paramsXml = a.match(/<wpml:actionActuatorFuncParam>([\s\S]*?)<\/wpml:actionActuatorFuncParam>/)?.[1] ?? '';
        const params: Record<string, string> = {};
        for (const m of paramsXml.matchAll(/<wpml:(\w+)>([^<]*)<\/wpml:\1>/g)) params[m[1]] = m[2];
        return { id: Number(tag(a, 'actionId')), func: tag(a, 'actionActuatorFunc') ?? '', params };
      });
      actions.push({ group: Number(tag(ag, 'actionGroupId')), start: Number(tag(ag, 'actionGroupStartIndex')), end: Number(tag(ag, 'actionGroupEndIndex')), funcs });
    }
    waypoints.push({
      lon, lat, index: Number(tag(pm, 'index')), h: Number(tag(pm, 'executeHeight')), speed: Number(tag(pm, 'waypointSpeed')),
      head: Number(tag(pm, 'waypointHeadingAngle')), turn: tag(pm, 'waypointTurnMode') ?? '', actions,
    });
  }
  return {
    ns: xml.match(/xmlns:wpml="([^"]+)"/)?.[1] ?? '', droneEnum: tag(xml, 'droneEnumValue'), finish: tag(xml, 'finishAction'),
    heightMode: tag(xml, 'executeHeightMode'), distance: Number(tag(xml, 'distance')), duration: Number(tag(xml, 'duration')), waypoints, stored,
  };
}

/** Structural checks DJI Fly is known to care about. Returns a list of problems (empty = fine). */
export function validateKmz(kmz: Uint8Array): string[] {
  const p = parseKmz(kmz);
  const errs: string[] = [];
  if (!p.stored) errs.push('KMZ entries are compressed; DJI Fly-written files are stored uncompressed.');
  if (p.waypoints.length < 2) errs.push('Fewer than 2 waypoints.');
  if (p.waypoints.length > MAVIC4PRO.maxWaypoints) errs.push(`More than ${MAVIC4PRO.maxWaypoints} waypoints.`);
  if (p.heightMode !== 'relativeToStartPoint') errs.push(`Height mode is ${p.heightMode}, expected relativeToStartPoint.`);
  const gids = p.waypoints.flatMap((w) => w.actions.map((a) => a.group));
  const aids = p.waypoints.flatMap((w) => w.actions.flatMap((a) => a.funcs.map((f) => f.id)));
  if (new Set(gids).size !== gids.length) errs.push('Duplicate actionGroupId (DJI Fly hides the waypoint list).');
  if (new Set(aids).size !== aids.length) errs.push('Duplicate actionId.');
  p.waypoints.forEach((w, i) => {
    if (w.index !== i) errs.push(`Waypoint ${i} has index ${w.index}.`);
    if (!Number.isFinite(w.head)) errs.push(`Waypoint ${i} heading is not a number.`);
    if (!Number.isFinite(w.h)) errs.push(`Waypoint ${i} height is not a number.`);
  });
  return errs;
}
