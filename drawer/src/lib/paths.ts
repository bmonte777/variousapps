// Path helpers for the three kinds of place Drawer shows:
//   local     /storage/emulated/0/Download   or   C:\Users\me\Documents
//   archive   <archive file>::/inner/folder
//   pcloud    pcloud:/Photos/2026
//   mega      mega:/Photos/2026
// Everything here is pure so the tests can run it under plain Node.

export const ARCH = '::';
export const PCLOUD = 'pcloud:';
export const MEGA = 'mega:';

export type LocKind = 'local' | 'archive' | 'pcloud' | 'mega';

/** The two clouds share one path shape: "<prefix>/folder/file". */
const CLOUDS: Record<'pcloud' | 'mega', { prefix: string; label: string }> = {
  pcloud: { prefix: PCLOUD, label: 'pCloud' },
  mega: { prefix: MEGA, label: 'MEGA' },
};
export const isCloud = (k: LocKind): k is 'pcloud' | 'mega' => k === 'pcloud' || k === 'mega';
const cloudOf = (p: string) => {
  const k = kindOf(p);
  return isCloud(k) ? CLOUDS[k] : null;
};

export function kindOf(p: string): LocKind {
  if (p.startsWith(PCLOUD)) return 'pcloud';
  if (p.startsWith(MEGA)) return 'mega';
  if (p.includes(ARCH)) return 'archive';
  return 'local';
}

export function splitArchive(p: string): { archive: string; inner: string } {
  const i = p.indexOf(ARCH);
  if (i < 0) return { archive: p, inner: '' };
  return { archive: p.slice(0, i), inner: p.slice(i + ARCH.length).replace(/^\/+/, '').replace(/\/+$/, '') };
}

export function archivePath(archive: string, inner: string): string {
  const clean = inner.replace(/^\/+/, '').replace(/\/+$/, '');
  return `${archive}${ARCH}/${clean}`.replace(/\/$/, '') || `${archive}${ARCH}/`;
}

export function isWindowsPath(p: string): boolean {
  return /^[A-Za-z]:[\\/]?/.test(p) || p.startsWith('\\\\');
}

export function sepOf(p: string): '/' | '\\' {
  return isWindowsPath(p) ? '\\' : '/';
}

export function basename(p: string): string {
  if (kindOf(p) === 'archive') {
    const { archive, inner } = splitArchive(p);
    return inner ? basename(inner) : basename(archive);
  }
  const t = p.replace(/[\\/]+$/, '');
  const c = cloudOf(t);
  if (c) {
    const body = t.slice(c.prefix.length);
    return body === '' || body === '/' ? c.label : body.slice(body.lastIndexOf('/') + 1);
  }
  const i = Math.max(t.lastIndexOf('/'), t.lastIndexOf('\\'));
  return i < 0 ? t : t.slice(i + 1) || t;
}

export function extOf(name: string): string {
  const i = name.lastIndexOf('.');
  if (i <= 0 || i === name.length - 1) return '';
  const e = name.slice(i + 1).toLowerCase();
  // double extensions that act as one
  if (/\.tar\.(gz|bz2|xz)$/i.test(name)) return 'tar.' + e;
  return e;
}

export function join(dir: string, name: string): string {
  const k = kindOf(dir);
  if (k === 'archive') {
    const { archive, inner } = splitArchive(dir);
    return archivePath(archive, inner ? `${inner}/${name}` : name);
  }
  if (isCloud(k)) {
    const { prefix } = CLOUDS[k];
    const body = dir.slice(prefix.length).replace(/\/+$/, '');
    return `${prefix}${body}/${name}`;
  }
  const s = sepOf(dir);
  return dir.endsWith('/') || dir.endsWith('\\') ? dir + name : dir + s + name;
}

export function parent(p: string): string | null {
  const k = kindOf(p);
  if (k === 'archive') {
    const { archive, inner } = splitArchive(p);
    if (!inner) return parent(archive);
    const i = inner.lastIndexOf('/');
    return i < 0 ? archivePath(archive, '') : archivePath(archive, inner.slice(0, i));
  }
  if (isCloud(k)) {
    const { prefix } = CLOUDS[k];
    const body = p.slice(prefix.length).replace(/\/+$/, '');
    if (body === '' || body === '/') return null;
    const i = body.lastIndexOf('/');
    return prefix + (i <= 0 ? '/' : body.slice(0, i));
  }
  const t = p.replace(/[\\/]+$/, '');
  if (/^[A-Za-z]:$/.test(t)) return null;
  const i = Math.max(t.lastIndexOf('/'), t.lastIndexOf('\\'));
  if (i < 0) return null;
  if (i === 0) return t.length > 1 ? '/' : null;
  const up = t.slice(0, i);
  return /^[A-Za-z]:$/.test(up) ? up + '\\' : up;
}

export function sameLocation(a: string, b: string): boolean {
  const n = (x: string) => x.replace(/[\\/]+$/, '').toLowerCase();
  return n(a) === n(b);
}

/** True when `p` is `dir` itself or lies inside it. */
export function isInside(p: string, dir: string): boolean {
  const n = (x: string) => x.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
  const a = n(p);
  const d = n(dir);
  return a === d || a.startsWith(d + '/');
}

export interface Crumb {
  label: string;
  path: string;
}

/** Breadcrumbs: the matching storage root (by label) followed by each folder below it. */
export function crumbs(p: string, roots: { label: string; path: string }[]): Crumb[] {
  const k = kindOf(p);
  if (k === 'archive') {
    const { archive, inner } = splitArchive(p);
    const out = crumbs(archive, roots);
    out.push({ label: out.length ? basename(archive) : basename(archive), path: archivePath(archive, '') });
    // The archive file itself already ended the crumbs of its folder, so replace the duplicate.
    if (out.length >= 2 && out[out.length - 2].path === archive) out.splice(out.length - 2, 1);
    let acc = '';
    for (const part of inner.split('/').filter(Boolean)) {
      acc = acc ? `${acc}/${part}` : part;
      out.push({ label: part, path: archivePath(archive, acc) });
    }
    return out;
  }
  if (isCloud(k)) {
    const { prefix, label } = CLOUDS[k];
    const out: Crumb[] = [{ label, path: prefix + '/' }];
    let acc = '';
    for (const part of p.slice(prefix.length).split('/').filter(Boolean)) {
      acc += '/' + part;
      out.push({ label: part, path: prefix + acc });
    }
    return out;
  }
  const norm = p.replace(/\\/g, '/');
  let best: { label: string; path: string } | null = null;
  for (const r of roots) {
    const rp = r.path.replace(/\\/g, '/').replace(/\/+$/, '');
    if ((norm.toLowerCase() === rp.toLowerCase() || norm.toLowerCase().startsWith(rp.toLowerCase() + '/')) && (!best || rp.length > best.path.replace(/\\/g, '/').replace(/\/+$/, '').length)) {
      best = r;
    }
  }
  const win = isWindowsPath(p);
  const out: Crumb[] = [];
  let baseLen = 0;
  if (best) {
    out.push({ label: best.label, path: best.path });
    baseLen = best.path.replace(/\\/g, '/').replace(/\/+$/, '').length;
  } else if (win) {
    const m = /^([A-Za-z]:)/.exec(p);
    out.push({ label: m ? m[1] : 'PC', path: (m ? m[1] : '') + '\\' });
    baseLen = m ? 2 : 0;
  } else {
    out.push({ label: '/', path: '/' });
    baseLen = 0;
  }
  let acc = best ? best.path.replace(/[\\/]+$/, '') : out[0].path.replace(/[\\/]+$/, '');
  for (const part of norm.slice(baseLen).split('/').filter(Boolean)) {
    acc = acc + (win ? '\\' : '/') + part;
    out.push({ label: part, path: acc });
  }
  return out;
}
