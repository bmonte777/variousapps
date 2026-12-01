import { describe, expect, it } from 'vitest';
import { WAYPOINT_DIR, adb, autoAssign, detectSlots, parseAdbDevices, parseStatLines, upload, restore, type Transport, type RemoteFile, type UploadRecord } from '../src/lib/engine';
import { fixture } from './helpers';

/** In-memory controller: DJI Fly's waypoint folder with placeholder missions. */
function fakeRc(n: number) {
  const files = new Map<string, { data: Uint8Array; mtime: number }>();
  const dummy = fixture('T0_Loading-test_4wp.kmz');
  for (let i = 0; i < n; i++) {
    const uuid = `0000000${i}-aaaa-bbbb-cccc-${String(i).padStart(12, '0')}`;
    files.set(`${WAYPOINT_DIR}/${uuid}/${uuid}.kmz`, { data: dummy, mtime: 1_700_000_000 + i * 60 });
  }
  const log: string[] = [];
  const t: Transport = {
    kind: 'adb',
    async listKmz() { return [...files].map(([path, f]): RemoteFile => ({ path, size: f.data.length, mtime: f.mtime })); },
    async read(p) { const f = files.get(p); if (!f) throw new Error('missing ' + p); return f.data; },
    async write(p, d) { log.push('write ' + p.split('/').pop()); files.set(p, { data: d, mtime: Date.now() / 1000 }); },
    async size(p) { return files.get(p)!.data.length; },
    async stopApp() { log.push('stop'); },
    async startApp() { log.push('start'); },
  };
  return { t, files, log };
}

describe('controller upload', () => {
  it('parses adb device and stat output', () => {
    expect(parseAdbDevices('List of devices attached\nABC123  device usb:1-1 product:rc model:RC_Pro_2\nXYZ unauthorized usb:2\n')).toEqual({ ready: ['ABC123'], unauthorized: ['XYZ'], offline: [] });
    const f = parseStatLines(`${WAYPOINT_DIR}/U1/U1.kmz|16350|1764590000\r\nfind: something\n`);
    expect(f).toEqual([{ path: `${WAYPOINT_DIR}/U1/U1.kmz`, size: 16350, mtime: 1764590000 }]);
    expect(adb.listKmz[1]).toContain('dji.go.v5/files/waypoint');
    expect(adb.listKmz[1]).toContain('dji.go.v6/files/waypoint');
  });

  it('lists placeholders newest first and pairs them in mission order', async () => {
    const { t } = fakeRc(4);
    const slots = await detectSlots(t);
    expect(slots).toHaveLength(4);
    expect(slots[0].mtime).toBeGreaterThan(slots[3].mtime);
    expect(slots.every((s) => s.waypoints === 4 && s.placeholder)).toBe(true);
    const { assignments, missing } = autoAssign(['T0', 'S', 'C1'], slots);
    expect(missing).toEqual([]);
    // Three newest placeholders, oldest of them first → T0.
    expect(assignments.map((a) => a.slot.mtime)).toEqual([slots[2].mtime, slots[1].mtime, slots[0].mtime]);
  });

  it('reports missions that have no placeholder', async () => {
    const { t } = fakeRc(1);
    const { missing } = autoAssign(['T0', 'S'], await detectSlots(t));
    expect(missing).toEqual(['S']);
  });

  it('stops DJI Fly, backs up, writes, verifies and restarts', async () => {
    const { t, log, files } = fakeRc(2);
    const slots = await detectSlots(t);
    const { assignments } = autoAssign(['T0', 'S'], slots);
    const backups: string[] = [];
    const payload = fixture('S_Splat-all-rings_145wp.kmz');
    const res = await upload(t, assignments, {
      build: (id, header) => { expect(header?.droneInfo).toContain('68'); return id === 'S' ? payload : fixture('T0_Loading-test_4wp.kmz'); },
      saveBackup: async (slot) => { backups.push(slot.uuid); return `backup/${slot.uuid}.kmz`; },
    });
    expect(res.ok).toBe(true);
    expect(res.restarted).toBe(true);
    expect(log[0]).toBe('stop');
    expect(log[log.length - 1]).toBe('start');
    expect(backups).toHaveLength(2);
    expect(files.get(assignments[1].slot.path)!.data).toBe(payload);
    expect(res.records[1].sha).toMatch(/^[0-9a-f]{64}$/);
  });

  it('recognises its own earlier upload and reuses that slot', async () => {
    const { t } = fakeRc(3);
    const slots0 = await detectSlots(t);
    const manifest: UploadRecord[] = [{ uuid: slots0[2].uuid, missionId: 'S', fileName: '', size: slots0[2].size, sha: '', at: '', backup: '' }];
    const slots = await detectSlots(t, manifest);
    const { assignments } = autoAssign(['S'], slots);
    expect(assignments[0].slot.uuid).toBe(slots0[2].uuid);
  });

  it('catches a failed copy', async () => {
    const { t } = fakeRc(1);
    const bad: Transport = { ...t, size: async () => 1 };
    const { assignments } = autoAssign(['T0'], await detectSlots(bad));
    const res = await upload(bad, assignments, { build: () => fixture('S_Splat-all-rings_145wp.kmz'), saveBackup: async () => 'b' });
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toMatch(/size check/);
  });

  it('restores a backup', async () => {
    const { t, files } = fakeRc(1);
    const [slot] = await detectSlots(t);
    const orig = files.get(slot.path)!.data;
    await t.write(slot.path, new Uint8Array([1, 2, 3]));
    await restore(t, slot, orig);
    expect(files.get(slot.path)!.data).toBe(orig);
  });
});
