/** Plain-text summary for the mission pack (readable on the phone in the field). */
import { fmtDuration } from './timing';
import type { MissionReport } from './export';
import type { Plan } from './types';
import type { LocalFrame } from './geo';

export function summaryText(plan: Plan, reports: MissionReport[], title: string, frame: LocalFrame): string {
  const t = frame.toLL(plan.takeoff.pos);
  const lines: string[] = [];
  lines.push(`${title} — Mavic 4 Pro mission pack`, `Planned ${new Date(plan.createdAt).toLocaleString()}`, '');
  lines.push(`TAKE-OFF  ${t.lat.toFixed(6)}, ${t.lon.toFixed(6)}${plan.takeoff.name ? `  (${plan.takeoff.name})` : ''}`);
  lines.push(`Heights are above the take-off point. Take off exactly there. Height shift vs subject base: ${plan.heightOffset >= 0 ? '+' : ''}${plan.heightOffset.toFixed(1)} m.`);
  lines.push(`Set DJI Fly return-to-home height to ${plan.options.rthHeight} m. Obstacle avoidance on (brake).`, '');
  lines.push('MISSIONS');
  for (const r of reports) lines.push(`  ${r.id.padEnd(5)} ${r.name}`, `        ${r.waypoints} points · ${r.photos ? r.photos + ' photos' : 'video'} · ${r.hMin}–${r.hMax} m · about ${fmtDuration(r.timing.duration)} · file ${r.file}`);
  lines.push('', 'CAMERA SETTINGS (set in DJI Fly — mission files cannot store them)');
  const seen = new Set<string>();
  for (const m of plan.missions) { if (seen.has(m.cameraNote)) continue; seen.add(m.cameraNote); lines.push(`  ${plan.missions.filter((x) => x.cameraNote === m.cameraNote).map((x) => x.id).join(', ')}: ${m.cameraNote}`); }
  if (plan.warnings.length) {
    lines.push('', 'CHECKS');
    for (const w of plan.warnings) lines.push(`  [${w.level}] ${w.message}${w.fix ? ' → ' + w.fix : ''}`);
  }
  lines.push('', 'LOADING', '  In DJI Fly save one 2-point mission per file, in the order above, then use MyMavic4 → Controller (or replace each placeholder KMZ by hand).');
  return lines.join('\r\n');
}
