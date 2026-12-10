"""Builds hush/shared/filters.json from EasyList's element-hiding lists (ads + cookie notices).

Run by CI before each build (fresh lists); the committed copy is the fallback.
Usage: python build_filters.py <dir with the four .txt lists> <output json>
"""
import json, re, sys, datetime, os

UNSUPPORTED = re.compile(r':(-abp-|has-text|xpath|matches-css|upward|remove|style|watch-attr|min-text-length|others|matches-path|matches-attr|matches-media|if|if-not|nth-ancestor)\b')

def ok(sel):
    sel = sel.strip()
    return sel and not UNSUPPORTED.search(sel) and '{' not in sel and '}' not in sel and len(sel) < 400

def parse(paths):
    generic, specific, exceptions = [], {}, {}
    seen = set()
    for p in paths:
        for raw in open(p, encoding='utf-8', errors='ignore'):
            line = raw.strip()
            if not line or line.startswith('!') or line.startswith('['):
                continue
            if '#?#' in line or '#$#' in line or '#%#' in line or '#@$#' in line or '#@?#' in line:
                continue
            if '#@#' in line:
                doms, sel = line.split('#@#', 1)
                if not ok(sel):
                    continue
                for d in (doms.split(',') if doms else []):
                    d = d.strip().lower()
                    if d and not d.startswith('~'):
                        exceptions.setdefault(d, []).append(sel)
                continue
            if '##' not in line:
                continue
            doms, sel = line.split('##', 1)
            if not ok(sel):
                continue
            if not doms:
                if sel not in seen:
                    seen.add(sel)
                    generic.append(sel)
                continue
            pos = [d.strip().lower() for d in doms.split(',') if d.strip() and not d.strip().startswith('~')]
            neg = [d.strip().lower()[1:] for d in doms.split(',') if d.strip().startswith('~')]
            for d in pos:
                specific.setdefault(d, []).append(sel)
            for d in neg:
                exceptions.setdefault(d, []).append(sel)
    return generic, specific, exceptions

TOKEN = re.compile(r'^([#.][A-Za-z0-9_-]+)')

def split_generic(generic):
    """Selectors keyed by their first class/id (added only when that class/id is on the page) + the rest (always added)."""
    keyed, lowly = {}, []
    for sel in generic:
        m = TOKEN.match(sel)
        if not m:
            lowly.append(sel)
            continue
        tok = m.group(1)
        keyed.setdefault(tok, []).append(sel)
    packed = {t: (1 if v == [t] else '\n'.join(v)) for t, v in keyed.items()}
    return lowly, packed

def pack(generic, specific, exceptions):
    lowly, keyed = split_generic(generic)
    return {'lowly': lowly, 'keyed': keyed, 'specific': specific, 'except': exceptions}

def main():
    src, out = sys.argv[1], sys.argv[2]
    j = lambda n: os.path.join(src, n)
    ag, asp, aex = parse([j('easylist_general_hide.txt'), j('easylist_specific_hide.txt')])
    cg, csp, cex = parse([j('easylist_cookie_general_hide.txt'), j('easylist_cookie_specific_hide.txt')])
    data = {
        'version': datetime.date.today().isoformat(),
        'ads': pack(ag, asp, aex),
        'cookies': pack(cg, csp, cex),
    }
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f"ads: {len(ag)} generic, {len(asp)} sites; cookies: {len(cg)} generic, {len(csp)} sites; {os.path.getsize(out)//1024} KB")

main()
