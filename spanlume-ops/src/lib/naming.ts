// File naming (Phase 2): YYYYMMDD_Client_Site_Service_vNN, ASCII only so every system accepts it.
import type { Job } from './models';

export function slugPart(s: string, max = 24): string {
  const words = s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => !/^(da|de|do|das|dos|del|la|el|e|y|the|of|and|lda|sa|sl)$/i.test(w));
  const camel = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('');
  return (camel || 'X').slice(0, max);
}

export function packageName(job: Job, version = job.version || 1): string {
  const d = (job.date || '').replace(/-/g, '') || '00000000';
  return `${d}_${slugPart(job.client)}_${slugPart(job.site)}_${job.service.toUpperCase()}_v${String(version).padStart(2, '0')}`;
}
