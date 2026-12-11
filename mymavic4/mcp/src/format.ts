/** Plain-text summaries of a plan for Claude to read and explain. */
import { LocalFrame, missionTiming, missionStats, CAMERA_MODES, FORMAT_LABEL, type Plan, type Mission } from '../../src/lib/engine';
import type { Project } from './shims/state';
import type { CoverageState } from '../../src/lib/planner';
import type { RunResult } from './pipeline';
import { sunDay, hhmm } from './pipeline';

export const fmtMin = (s: number) => `${Math.floor(s / 60)} min ${String(Math.round(s % 60)).padStart(2, '0')} s`;
const pct = (v: number) => `${Math.round(v * 100)} %`;

export function missionRows(plan: Plan): { m: Mission; photos: number; mb: number; seconds: number; hMin: number; hMax: number; dist: number }[] {
  const tp = { takeoff: plan.takeoff.pos, rthHeight: plan.options.rthHeight };
  return plan.missions.map((m) => {
    const st = missionStats(m, plan.options.photoFormat);
    const t = missionTiming(m, tp);
    const hs = m.wps.map((w) => w.h);
    return { m, photos: st.photos, mb: st.storageMB, seconds: t.duration, hMin: Math.min(...hs), hMax: Math.max(...hs), dist: t.distance };
  });
}

export function coverageText(st: CoverageState | null): string {
  if (!st) return '';
  const r = st.result;
  const lines = [`Splat coverage (${r.source === 'lidar' ? 'LiDAR 3D model' : 'outline model'}, ${r.views} photos, ${Math.round(r.totalArea)} m² of walls and roofs): good ${pct(r.good)} · thin ${pct(r.thin)} · not seen ${pct(r.none)}.`];
  if (r.zones.length) lines.push(`Weak spots: ${r.zones.slice(0, 6).map((z) => `${z.label} (${Math.round(z.area)} m², ${z.worst === 'none' ? 'not seen' : 'thin'})`).join('; ')}${r.zones.length > 6 ? `; +${r.zones.length - 6} more` : ''}.`);
  else lines.push('No weak spots: every part of the subject is seen from at least five directions.');
  return lines.join('\n');
}

export function planSummary(p: Project, plan: Plan, run: RunResult | null, cov: CoverageState | null): string {
  const fr = new LocalFrame(plan.origin);
  const rows = missionRows(plan);
  const tl = fr.toLL(plan.takeoff.pos);
  const totalS = rows.reduce((a, r) => a + r.seconds, 0);
  const photos = rows.reduce((a, r) => a + r.photos, 0);
  const gb = rows.reduce((a, r) => a + r.mb, 0) / 1024;
  const day = sunDay(plan.origin, p.date);
  const kind = p.kind ?? 'subject';
  const out: string[] = [];
  out.push(`PROJECT "${p.title}" (id ${p.id}) — ${kind}${p.presetId ? `, type ${p.presetId}` : ''}`);
  if (kind === 'subject' && p.subject) {
    out.push(`Subject: ${p.subject.name}; walls ${p.subject.wallHeight} m, top ${p.subject.topHeight} m${p.subject.tallParts.length ? `, ${p.subject.tallParts.length} tall part(s)` : ''}; heights ${p.subject.lidar ? 'measured by DGT LiDAR' : 'estimated from the map'}; ground ${p.subject.ground ?? '—'} m.`);
  }
  out.push(`Take-off: ${plan.takeoff.name ?? 'take-off'} at ${tl.lat.toFixed(6)}, ${tl.lon.toFixed(6)} (ground ${plan.takeoff.ground.toFixed(1)} m; heights shifted ${plan.heightOffset >= 0 ? '+' : ''}${plan.heightOffset.toFixed(1)} m).${run?.takeoff ? ` CHOSEN AUTOMATICALLY — ${run.takeoff.checked} Ask the pilot to confirm or give the real spot.` : ''}`);
  out.push(`Day ${p.date}, start ${p.startTime ?? '11:00'}${run?.bestReason ? ` (best start: ${run.bestReason})` : ''}; ${p.sunny ? 'clear sky' : 'overcast'}; sunrise ${hhmm(day.sunrise)}, solar noon ${hhmm(day.noon)}, sunset ${hhmm(day.sunset)}; splat window ${hhmm(day.splatWindow[0])}–${hhmm(day.splatWindow[1])}.`);
  if (run?.forecastNote) out.push(run.forecastNote);
  if (run?.verdict) out.push(`Flying-window weather: ${run.verdict.label.toUpperCase()} — ${run.verdict.reasons.join('; ')}.`);
  const opt = plan.options;
  const camMode = kind === 'pano' ? (p.pano?.mode ?? 'medium48') : opt.cameraMode;
  out.push(`Camera: ${CAMERA_MODES[camMode]?.label ?? camMode}, ${FORMAT_LABEL[opt.photoFormat] ?? opt.photoFormat}; detail level ${opt.detail}; battery budget ${opt.batteryMinutes} min${opt.tempC != null || opt.windKmh != null ? ` (shortened for ${opt.tempC ?? '—'} °C / ${opt.windKmh ?? '—'} km/h)` : ''}; RTH ${opt.rthHeight} m; ceiling ${opt.maxHeight} m.`);
  out.push('');
  out.push('FLIGHTS (one KMZ each, fly in this order):');
  for (const r of rows) {
    out.push(`- ${r.m.id}: ${r.m.name} — ${r.m.wps.length} points, ${r.m.kind === 'video' ? 'video' : `${r.photos} photos`}, ${fmtMin(r.seconds)}, ${Math.round(r.hMin)}–${Math.round(r.hMax)} m above take-off, ${Math.round(r.dist)} m path.${r.m.cameraNote ? ` Camera: ${r.m.cameraNote}` : ''}`);
  }
  out.push(`Total: ${rows.length} flights, about ${Math.round(totalS / 60 + 4 * Math.max(0, rows.length - 1))} min with battery swaps, ${photos} photos ≈ ${gb.toFixed(1)} GB.`);
  if (run?.fixes.length) out.push(`Fixes applied automatically: ${run.fixes.join(', ')}.`);
  if (run?.coverageBefore && cov && run.coverageBefore.good !== cov.result.good) out.push(`Coverage before the gap-fill flight: good ${pct(run.coverageBefore.good)}.`);
  const ct = coverageText(cov);
  if (ct) out.push('', ct);
  const sorted = [...plan.warnings].sort((a, b) => ({ danger: 0, caution: 1, info: 2 }[a.level] - { danger: 0, caution: 1, info: 2 }[b.level]));
  if (sorted.length) {
    out.push('', 'CHECKS:');
    for (const w of sorted.slice(0, 40)) out.push(`- [${w.level}] ${w.message}${w.action ? ` (fix available: ${w.action.kind === 'raise' ? `raise ${w.action.mission} by ${Math.ceil(w.action.by)} m` : `${String(w.action.key)} = ${w.action.value}`})` : ''}`);
    if (sorted.length > 40) out.push(`- …and ${sorted.length - 40} more notes.`);
  }
  return out.join('\n');
}
