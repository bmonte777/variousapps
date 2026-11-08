#!/usr/bin/env python3
"""Creates the logo set from brand.json. Wordmark outlines come from Geist Mono."""
import json, os, subprocess, io
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
ROOT=os.path.abspath(os.path.dirname(__file__)+'/..'); B=json.load(open(ROOT+'/brand/brand.json')); C=B['colors']
OUT=ROOT+'/deliverables/brand/logo'; os.makedirs(OUT+'/svg',exist_ok=True); os.makedirs(OUT+'/png',exist_ok=True); os.makedirs(OUT+'/favicon',exist_ok=True)
f=TTFont(ROOT+'/brand/fonts/geist-mono-latin-wght-normal.woff2'); f=instancer.instantiateVariableFont(f,{'wght':500})
gs=f.getGlyphSet(); cmap=f.getBestCmap(); upem=f['head'].unitsPerEm
def word(text,size,x0,y0):
    s=size/upem; x=x0; d=[]
    for ch in text:
        g=gs[cmap[ord(ch)]]; p=SVGPathPen(gs); g.draw(TransformPen(p,(s,0,0,-s,x,y0))); d.append(p.getCommands()); x+=g.width*s
    return ' '.join(d),x
GRAD=f'<defs><linearGradient id="t" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="{C["thermal_low"]}"/><stop offset=".55" stop-color="{C["thermal_mid"]}"/><stop offset="1" stop-color="{C["thermal_high"]}"/></linearGradient></defs>'
def mark(frame,x,tx=0,ty=0,s=1):
    fr='M8 30V8h22M70 8h22v22M92 70v22H70M30 92H8V70'
    xp='M34 34l32 32M66 34L34 66'
    return f'<g transform="translate({tx} {ty}) scale({s})" fill="none" stroke-linecap="butt" stroke-linejoin="miter"><path d="{fr}" stroke="{frame}" stroke-width="8"/><path d="{xp}" stroke="{x}" stroke-width="10" stroke-linecap="round"/></g>'
def icon(frame,x,bg=None,grad=True):
    if bg: return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-16 -16 132 132">{GRAD if grad else ""}<rect x="-16" y="-16" width="132" height="132" fill="{bg}"/>{mark(frame,x)}</svg>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">{GRAD if grad else ""}{mark(frame,x)}</svg>'
def primary(frame,x,txt,bg=None,grad=True):
    d,end=word(B['wordmark'],64,124,73); w=round(end+12)
    if bg: return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 -30 {w+60} 160">{GRAD if grad else ""}<rect x="-30" y="-30" width="{w+60}" height="160" fill="{bg}"/>{mark(frame,x)}<path d="{d}" fill="{txt}"/></svg>'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} 100">{GRAD if grad else ""}{mark(frame,x)}<path d="{d}" fill="{txt}"/></svg>'
T='url(#t)'; ink=C['ink']; paper='#FFFFFF'; g=C['graphite']
V={'vectrotor-primary-on-light':primary(ink,T,ink),'vectrotor-primary-on-dark':primary(paper,T,paper),'vectrotor-primary-on-light-bg':primary(ink,T,ink,bg=paper),'vectrotor-primary-on-dark-bg':primary(paper,T,paper,bg=g),
'vectrotor-icon-on-light':icon(ink,T),'vectrotor-icon-on-dark':icon(paper,T),'vectrotor-icon-on-dark-bg':icon(paper,T,bg=g),
'vectrotor-mono-black':primary('#000000','#000000','#000000',grad=False),'vectrotor-mono-white':primary('#FFFFFF','#FFFFFF','#FFFFFF',grad=False),'vectrotor-icon-mono-black':icon('#000000','#000000',grad=False),'vectrotor-icon-mono-white':icon('#FFFFFF','#FFFFFF',grad=False)}
for n,s in V.items():
    open(f'{OUT}/svg/{n}.svg','w').write(s)
    w=2000 if 'icon' not in n else 1024
    subprocess.check_call(['rsvg-convert','-w',str(w),'-o',f'{OUT}/png/{n}.png',f'{OUT}/svg/{n}.svg'])
fav=icon(paper,T,bg=g); open(f'{OUT}/favicon/favicon.svg','w').write(fav)
for s in (16,32,48,64,180,192,512):
    subprocess.check_call(['rsvg-convert','-w',str(s),'-h',str(s),'-o',f'{OUT}/favicon/favicon-{s}.png',f'{OUT}/favicon/favicon.svg'])
from PIL import Image
Image.open(f'{OUT}/favicon/favicon-64.png').save(f'{OUT}/favicon/favicon.ico',sizes=[(16,16),(32,32),(48,48),(64,64)])
print('ok',len(V))
