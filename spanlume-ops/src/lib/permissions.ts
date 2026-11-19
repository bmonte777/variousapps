// The permissions countdown (OM-RK permissions register). Lead times from Phase 3:
// PT AAN 10 days (standing 60-day authorisations per municipality), ES Interior notice 5 calendar
// days for urban jobs, ENAIRE Planea 10 days above 60 m in controlled airspace, owner consent in ES.
import type { Job, Permission, PermissionKind } from './models';
import { addDaysISO, daysBetween, todayISO } from './models';

export const LEAD_DAYS: Record<PermissionKind, number> = {
  aan: 10,
  'aan-standing': 10,
  interior: 5,
  enaire: 10,
  owner: 2,
  other: 0,
};

export interface DueItem {
  key: string;
  kind: PermissionKind;
  jobId?: string;
  permissionId?: string;
  label: string;
  municipality: string;
  dueBy: string;
  daysLeft: number;
  done: boolean;
  coveredBy?: string; // standing AAN reference
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();

/** A standing AAN that covers this municipality on this date. */
export function standingFor(job: Job, perms: Permission[]): Permission | undefined {
  return perms.find(
    (p) =>
      p.kind === 'aan-standing' &&
      !!p.filedOn &&
      norm(p.municipality) === norm(job.municipality) &&
      (!p.validFrom || p.validFrom <= job.date) &&
      (!p.validTo || job.date <= p.validTo),
  );
}

/** What a job needs, as due items (done when a matching permission has been filed). */
export function requiredFor(job: Job, perms: Permission[], today = todayISO()): DueItem[] {
  const out: DueItem[] = [];
  const mine = perms.filter((p) => p.jobId === job.id);
  const add = (kind: PermissionKind, label: string) => {
    const p = mine.find((x) => x.kind === kind);
    const dueBy = p?.dueBy || addDaysISO(job.date, -LEAD_DAYS[kind]);
    out.push({
      key: `${job.id}:${kind}`,
      kind,
      jobId: job.id,
      permissionId: p?.id,
      label,
      municipality: job.municipality,
      dueBy,
      daysLeft: daysBetween(today, dueBy),
      done: !!p?.filedOn,
    });
  };
  if (job.status === 'delivered' || job.status === 'archived') return out;
  if (job.country === 'PT') {
    const st = standingFor(job, perms);
    if (st) {
      out.push({
        key: `${job.id}:aan`,
        kind: 'aan',
        jobId: job.id,
        label: 'AAN imaging authorisation',
        municipality: job.municipality,
        dueBy: job.date,
        daysLeft: daysBetween(today, job.date),
        done: true,
        coveredBy: st.reference || 'standing',
      });
    } else add('aan', 'AAN imaging authorisation');
  } else {
    if (job.urban) add('interior', 'Interior notice (urban)');
    if (job.controlled) add('enaire', 'ENAIRE Planea coordination');
    add('owner', 'Owner consent (art. 39/40)');
  }
  return out;
}

/** Standing AANs that run out soon: renew 10 days before the end. */
export function renewals(perms: Permission[], today = todayISO()): DueItem[] {
  return perms
    .filter((p) => p.kind === 'aan-standing' && p.validTo)
    .map((p) => {
      const dueBy = addDaysISO(p.validTo!, -LEAD_DAYS['aan-standing']);
      return {
        key: `renew:${p.id}`,
        kind: 'aan-standing' as const,
        permissionId: p.id,
        label: 'Renew standing AAN',
        municipality: p.municipality,
        dueBy,
        daysLeft: daysBetween(today, dueBy),
        done: false,
      };
    })
    .filter((d) => d.daysLeft <= 21);
}

/** Every open item across jobs, soonest first. */
export function countdown(jobs: Job[], perms: Permission[], horizonDays = 21, today = todayISO()): DueItem[] {
  const items = jobs.flatMap((j) => requiredFor(j, perms, today)).filter((d) => !d.done && d.daysLeft <= horizonDays);
  return [...items, ...renewals(perms, today)].sort((a, b) => a.daysLeft - b.daysLeft);
}

/** Earliest bookable flight date for a new job, given the lead time it will need. */
export function earliestDate(country: 'PT' | 'ES', urban: boolean, municipality: string, perms: Permission[], today = todayISO()): string {
  if (country === 'PT') {
    const fake = { country, municipality, date: addDaysISO(today, 1) } as Job;
    return standingFor(fake, perms) ? addDaysISO(today, 1) : addDaysISO(today, LEAD_DAYS.aan);
  }
  return addDaysISO(today, urban ? 7 : 2);
}
