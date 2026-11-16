// The translation matcher behind tr.svelte.ts › tx(), as a pure function so the tests can run it.
// `phrases`: exact English → Portuguese. `templates`: English with {0} {1}… → Portuguese with the
// same placeholders; whatever fills a placeholder is translated again when it is known text.
// {1:t} in an English template only matches a time (07:30), so names with spaces stay whole.

export function makeTx(phrases: Record<string, string>, templates: Record<string, string>) {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rules = Object.entries(templates)
    .sort((a, b) => b[0].length - a[0].length)
    .map(([en, pt]) => ({
      re: new RegExp('^' + en.split(/\{(\d+(?::t)?)\}/).map((part, i) => (i % 2 ? (part.endsWith(':t') ? `(?<g${part.slice(0, -2)}>\\d{1,2}:\\d{2})` : `(?<g${part}>.+?)`) : esc(part))).join('') + '$', 's'),
      pt,
    }));
  const cache = new Map<string, string>();
  const tx = (en: string): string => {
    if (!en) return en;
    const hit = cache.get(en);
    if (hit !== undefined) return hit;
    let out: string | null = phrases[en] ?? null;
    if (out == null) {
      for (const r of rules) {
        const m = r.re.exec(en);
        if (!m) continue;
        out = r.pt.replace(/\{(\d+)\}/g, (_, i) => tx(m.groups?.['g' + i] ?? ''));
        break;
      }
    }
    out ??= en;
    if (cache.size > 4000) cache.clear();
    cache.set(en, out);
    return out;
  };
  return tx;
}
