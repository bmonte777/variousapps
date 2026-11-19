/// <reference lib="webworker" />
// Decodes a DJI Pilot 2 flight record (dji-log-parser WebAssembly) and returns a flight summary.
import { DJILog } from 'dji-log-parser-js';

type Req =
  | { id: number; op: 'inspect'; bytes: Uint8Array }
  | { id: number; op: 'decode'; bytes: Uint8Array; keychains: unknown | null };

interface Frame {
  osd: { flyTime: number; isMotorOn: boolean; height: number; latitude: number; longitude: number };
  battery: { chargeLevel: number; cellVoltages: number[]; temperature: number };
}

self.onmessage = (ev: MessageEvent<Req>) => {
  const m = ev.data;
  try {
    const log = new DJILog(m.bytes);
    const version = log.version;
    const d = log.details as unknown as Record<string, unknown>;
    if (m.op === 'inspect') {
      const request = version >= 13 ? log.keychainsRequest() : null;
      (self as unknown as Worker).postMessage({ id: m.id, ok: true, result: { version, details: d, request } });
      return;
    }
    const kc = (m.keychains ?? undefined) as Parameters<typeof log.frames>[0];
    const frames = log.frames(version >= 13 ? kc : undefined) as unknown as Frame[];
    const on = frames.filter((f) => f.osd?.isMotorOn);
    const use = on.length ? on : frames;
    let lowCell = Infinity;
    let maxTemp = -Infinity;
    let maxH = 0;
    for (const f of use) {
      for (const v of f.battery?.cellVoltages || []) if (v > 2 && v < lowCell) lowCell = v;
      if (f.battery?.temperature > maxTemp) maxTemp = f.battery.temperature;
      if (f.osd?.height > maxH) maxH = f.osd.height;
    }
    const start = Date.parse(String(d.startTime || '')) || 0;
    const firstOn = use[0]?.osd?.flyTime ?? 0;
    const lastOn = use[use.length - 1]?.osd?.flyTime ?? Number(d.totalTime || 0);
    const result = {
      version,
      takeoff: start ? start + firstOn * 1000 : 0,
      landing: start ? start + lastOn * 1000 : 0,
      startPct: use[0]?.battery?.chargeLevel,
      endPct: use[use.length - 1]?.battery?.chargeLevel,
      lowCellV: Number.isFinite(lowCell) ? Math.round(lowCell * 1000) / 1000 : undefined,
      battTempC: Number.isFinite(maxTemp) ? Math.round(maxTemp * 10) / 10 : undefined,
      maxHeightM: Math.round(Math.max(maxH, Number(d.maxHeight || 0)) * 10) / 10,
      distanceM: Math.round(Number(d.totalDistance || 0)),
      aircraftSn: String(d.aircraftSn || ''),
      batterySn: String(d.batterySn || ''),
      aircraftName: String(d.aircraftName || ''),
      lat: Number(d.latitude || 0) || use.find((f) => f.osd?.latitude)?.osd.latitude,
      lng: Number(d.longitude || 0) || use.find((f) => f.osd?.longitude)?.osd.longitude,
    };
    (self as unknown as Worker).postMessage({ id: m.id, ok: true, result });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id: m.id, ok: false, error: String((e as Error)?.message || e) });
  }
};
