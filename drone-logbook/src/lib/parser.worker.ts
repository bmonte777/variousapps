/// <reference lib="webworker" />
// Runs the dji-log-parser WebAssembly off the main thread.
import { DJILog } from 'dji-log-parser-js';
import { buildFlight, type DetailsLike, type FrameLike, type RecordLike } from './decode';

type Req =
  | { id: number; op: 'inspect'; bytes: Uint8Array }
  | { id: number; op: 'decode'; bytes: Uint8Array; keychains: unknown | null };

self.onmessage = (ev: MessageEvent<Req>) => {
  const m = ev.data;
  try {
    const log = new DJILog(m.bytes);
    if (m.op === 'inspect') {
      const version = log.version;
      const details = log.details as unknown as DetailsLike;
      let request: unknown = null;
      if (version >= 13) request = log.keychainsRequest();
      (self as unknown as Worker).postMessage({ id: m.id, ok: true, result: { version, details, request } });
      return;
    }
    const version = log.version;
    const details = log.details as unknown as DetailsLike;
    const kc = (m.keychains ?? undefined) as Parameters<typeof log.frames>[0];
    const frames = log.frames(version >= 13 ? kc : undefined) as unknown as FrameLike[];
    let records: RecordLike[] | null = null;
    try {
      records = (log.records(version >= 13 ? kc : undefined) as unknown as RecordLike[]).filter((r) => r.type === 'CenterBattery');
    } catch {
      records = null;
    }
    const out = buildFlight(version, details, frames, records);
    (self as unknown as Worker).postMessage({ id: m.id, ok: true, result: out });
  } catch (e) {
    (self as unknown as Worker).postMessage({ id: m.id, ok: false, error: String((e as Error)?.message || e) });
  }
};
