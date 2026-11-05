// App icons straight from each repo: the 128 px PNG when there is one, otherwise the Android
// adaptive icon (vector drawables) turned into an SVG. Returned as data: URLs for caching.

import { GitHub, GitHubError } from './github.ts';

async function fileBase64(gh: GitHub, repo: string, path: string, ref: string): Promise<string | null> {
  try {
    const j = await gh.json<{ content?: string; encoding?: string }>(`/repos/${repo}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(ref)}`);
    return j.content ? j.content.replace(/\s/g, '') : null;
  } catch (e) {
    if (e instanceof GitHubError && e.status === 404) return null;
    throw e;
  }
}

/** #AARRGGBB / #RRGGBB / #RGB → CSS colour */
export function androidColor(c: string | null | undefined): string | null {
  if (!c) return null;
  const v = c.trim();
  let m = /^#([0-9a-f]{2})([0-9a-f]{6})$/i.exec(v);
  if (m) {
    const a = parseInt(m[1], 16) / 255;
    const rgb = m[2];
    return `rgba(${parseInt(rgb.slice(0, 2), 16)},${parseInt(rgb.slice(2, 4), 16)},${parseInt(rgb.slice(4, 6), 16)},${a.toFixed(3)})`;
  }
  m = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(v);
  if (m) return v;
  return null;
}

const attr = (tag: string, name: string) => new RegExp(`android:${name}\\s*=\\s*"([^"]*)"`).exec(tag)?.[1] ?? null;
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Android <vector> XML → SVG body (paths and groups; gradients become their first colour). */
export function vectorToSvg(xml: string, colors: Record<string, string>): { body: string; vw: number; vh: number } | null {
  const vtag = /<vector\b[^>]*>/.exec(xml)?.[0];
  if (!vtag) return null;
  const vw = Number(attr(vtag, 'viewportWidth') || 108);
  const vh = Number(attr(vtag, 'viewportHeight') || 108);
  const col = (v: string | null) => {
    if (!v) return null;
    if (v.startsWith('@color/') || v.startsWith('@android:color/')) {
      const k = v.split('/').pop()!;
      return androidColor(colors[k]) || (k === 'white' ? '#fff' : k === 'black' ? '#000' : null);
    }
    return androidColor(v);
  };
  let out = '';
  const re = /<(\/?)(group|path|clip-path)\b([^>]*?)(\/?)>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const [, close, kind, attrs, selfClose] = m;
    const tag = `<${kind}${attrs}>`;
    if (kind === 'group') {
      if (close) out += '</g>';
      else {
        const tx = Number(attr(tag, 'translateX') || 0);
        const ty = Number(attr(tag, 'translateY') || 0);
        const sx = Number(attr(tag, 'scaleX') || 1);
        const sy = Number(attr(tag, 'scaleY') || 1);
        const rot = Number(attr(tag, 'rotation') || 0);
        const px = Number(attr(tag, 'pivotX') || 0);
        const py = Number(attr(tag, 'pivotY') || 0);
        const t = `translate(${tx} ${ty}) translate(${px} ${py}) rotate(${rot}) scale(${sx} ${sy}) translate(${-px} ${-py})`;
        out += `<g transform="${t}">`;
        if (selfClose) out += '</g>';
      }
    } else if (kind === 'path' && !close) {
      const d = attr(tag, 'pathData');
      if (!d) continue;
      let fill = col(attr(tag, 'fillColor'));
      if (!fill) {
        // gradient fills: take the first stop colour found after this path
        const after = xml.slice(m.index, m.index + 1200);
        fill = androidColor(/android:(?:startColor|color)\s*=\s*"([^"]+)"/.exec(after)?.[1]) || 'none';
      }
      const stroke = col(attr(tag, 'strokeColor'));
      const sw = attr(tag, 'strokeWidth');
      const fa = attr(tag, 'fillAlpha');
      const rule = attr(tag, 'fillType') === 'evenOdd' ? ' fill-rule="evenodd"' : '';
      out += `<path d="${esc(d)}" fill="${fill}"${fa ? ` fill-opacity="${fa}"` : ''}${stroke ? ` stroke="${stroke}" stroke-width="${sw || 1}"` : ''}${rule}/>`;
    }
  }
  return { body: out, vw, vh };
}

function colorsFrom(xmls: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const x of xmls) for (const m of x.matchAll(/<color\s+name="([^"]+)"\s*>\s*([^<\s]+)\s*<\/color>/g)) map[m[1]] = m[2];
  return map;
}

/** Fetch an app's icon as a data URL. `iconPath` comes from discovery (PNG or adaptive-icon XML). */
export async function fetchIcon(gh: GitHub, repo: string, ref: string, iconPath: string): Promise<string | null> {
  if (/\.(png|webp)$/i.test(iconPath)) {
    const b64 = await fileBase64(gh, repo, iconPath, ref);
    return b64 ? `data:image/${iconPath.toLowerCase().endsWith('.webp') ? 'webp' : 'png'};base64,${b64}` : null;
  }
  if (!iconPath.endsWith('.xml')) return null;
  const res = iconPath.replace(/\/mipmap-anydpi(-v26)?\/[^/]+$/, '');
  const adaptive = await gh.fileText(repo, iconPath, ref);
  if (!adaptive) return null;
  const bgRef = /<background[^>]*android:drawable="([^"]+)"/.exec(adaptive)?.[1] || null;
  const fgRef = /<foreground[^>]*android:drawable="([^"]+)"/.exec(adaptive)?.[1] || null;
  const colorFiles = await Promise.all(['values/colors.xml', 'values/ic_launcher_background.xml'].map((p) => gh.fileText(repo, `${res}/${p}`, ref)));
  const colors = colorsFrom(colorFiles.filter((x): x is string => !!x));
  const drawable = async (r: string | null) => {
    if (!r) return null;
    if (r.startsWith('@color/')) return { color: androidColor(colors[r.slice(7)]) || '#333' };
    if (r.startsWith('@drawable/') || r.startsWith('@mipmap/')) {
      const [dir, name] = r.slice(1).split('/');
      const xml = (await gh.fileText(repo, `${res}/${dir}/${name}.xml`, ref)) || (await gh.fileText(repo, `${res}/${dir}-v24/${name}.xml`, ref));
      if (xml) return { svg: vectorToSvg(xml, colors) };
    }
    return null;
  };
  const [bg, fg] = await Promise.all([drawable(bgRef), drawable(fgRef)]);
  // Adaptive icons are 108×108 with the visible part in the middle 72×72: crop to that.
  let inner = '';
  if (bg && 'color' in bg) inner += `<rect width="108" height="108" fill="${bg.color}"/>`;
  else if (bg && 'svg' in bg && bg.svg) inner += `<svg viewBox="0 0 ${bg.svg.vw} ${bg.svg.vh}" width="108" height="108" preserveAspectRatio="none">${bg.svg.body}</svg>`;
  else inner += `<rect width="108" height="108" fill="#2b2f33"/>`;
  if (fg && 'svg' in fg && fg.svg) inner += `<svg viewBox="0 0 ${fg.svg.vw} ${fg.svg.vh}" width="108" height="108">${fg.svg.body}</svg>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="18 18 72 72" width="128" height="128">${inner}</svg>`;
  const bytes = new TextEncoder().encode(svg);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return `data:image/svg+xml;base64,${btoa(bin)}`;
}
