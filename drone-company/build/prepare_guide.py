#!/usr/bin/env python3
import os,re,glob
from openpyxl import load_workbook
R=os.path.abspath(os.path.dirname(__file__)+'/..')
Q=load_workbook(R+'/deliverables/tools/Vectrotor_Quote_Calculator.xlsx',data_only=True)
M=load_workbook(R+'/deliverables/tools/Vectrotor_Startup_and_Financial_Model.xlsx',data_only=True)
e0=lambda v:'€{:,.0f}'.format(v) if v else '–'; e2=lambda v:'€{:,.2f}'.format(v)
def tbl(h,rows): return '\n'.join(['| '+' | '.join(h)+' |','|'+'---|'*len(h)]+['| '+' | '.join(str(x) for x in r)+' |' for r in rows])
r=Q['Rates']
def find(t):
    for row in r.iter_rows(min_col=2,max_col=2):
        if row[0].value==t: return row[0].row
REG=[(r.cell(i,2).value,r.cell(i,3).value,r.cell(i,4).value,r.cell(i,5).value) for i in range(5,9)]
T={}
T['regions']=tbl(['Region','Price factor','Typical VAT','Min. call-out factor'],[[a,f'{b:.2f}',f'{c:.0%}',f'{d:.2f}'] for a,b,c,d in REG])
def rates(h0,n):
    return [[r.cell(i,c).value for c in range(2,8)] for i in range(h0,h0+n)]
w=rates(find('Render facade, light soiling'),12)
T['wash_rates']=tbl(['Surface','Unit','Portugal and Iberia','Western Europe','DACH and Nordics','Central and Eastern Europe'],[[x[0],x[4],*[e2(x[1]*f[1]) for f in REG]] for x in w])
ins=rates(find('Roof inspection'),8)
T['ins_rates']=tbl(['Service','Unit','Portugal and Iberia','Western Europe','DACH and Nordics','Central and Eastern Europe','Minimum, Portugal'],[[x[0],x[5],*[e0(x[1]*f[1]) for f in REG],e0(x[2])] for x in ins])
sur=rates(find('Orthomosaic'),6)
T['sur_rates']=tbl(['Deliverable','Unit','Portugal and Iberia','Western Europe','DACH and Nordics','Central and Eastern Europe','Minimum, Portugal'],[[x[0],x[5],*[e2(x[1]*f[1]) for f in REG],e0(x[2])] for x in sur])
ws=Q['Washing Quote']; wi=Q['Inspection Quote']; wu=Q['Survey Quote']
g=lambda s,row,c: s.cell(row,c).value
T['alternatives']=tbl(['Sample','Vectrotor quote','Scaffold and manual','Rope access','Lift and crew','Saving vs scaffold'],[[f"{g(ws,7,c)}, {g(ws,8,c):,} units",e0(g(ws,29,c)),e0(g(ws,45,c)),e0(g(ws,46,c)),e0(g(ws,47,c)),f"{g(ws,48,c):.0%}"] for c in (3,4,5)])
S=[]
for c,l in zip((3,4,5),'ABC'):
    S.append([f'Washing {l}',f"{g(ws,7,c)}; {g(ws,8,c):,} units; {g(ws,6,c)}; soil {g(ws,9,c).lower()}, {g(ws,10,c)}, {g(ws,11,c).lower()} access; {g(ws,12,c)} km",e0(g(ws,40,c)),e0(g(ws,29,c)),f"{g(ws,42,c):.0%}"])
for c,l in zip((3,4,5),'ABC'):
    S.append([f'Inspection {l}',f"{g(wi,7,c)}; {g(wi,8,c):g} {g(wi,11,c)}; {g(wi,6,c)}; {g(wi,9,c)} km; retainer {g(wi,10,c):.0%}",e0(g(wi,33,c)),e0(g(wi,23,c)),f"{g(wi,35,c):.0%}"])
for c,l in zip((3,4,5),'ABC'):
    add=[n for n,row in (('DSM+DTM',10),('contours',11),('ground control',12)) if g(wu,row,c)=='Yes']
    S.append([f'Survey {l}',f"{g(wu,7,c)}; {g(wu,8,c):g} {g(wu,15,c)}; {g(wu,6,c)}; {g(wu,13,c)} km"+(('; plus '+', '.join(add)) if add else ''),e0(g(wu,42,c)),e0(g(wu,31,c)),f"{g(wu,44,c):.0%}"])
T['samples']=tbl(['Quote','Job','Direct cost','Price ex VAT','Gross margin'],S)
c=M['Startup Costs']; rows=[]; 
for row in c.iter_rows(min_row=5,max_col=10,values_only=True):
    n=row[1]
    if not n: continue
    if n.startswith('Subtotal') or n.startswith('Contingency') or n.startswith('TOTAL'):
        rows.append([f'**{n}**','','',f'**{e0(row[6])}**',f'**{e0(row[7])}**',f'**{e0(row[8])}**','']); continue
    if row[2] is None:
        rows.append([f'**{n}**','','','','','','']); continue
    src=(row[9] or '').split(':')[0]
    rows.append([n,e2(row[2]),f'{row[3]} / {row[4]} / {row[5]}',e0(row[6]),e0(row[7]),e0(row[8]),src])
T['build_levels']=tbl(['Item','Unit price','Qty S / P / F','Starter','Professional','Full fleet','Source or basis'],rows)
tot=[x for x in rows if x[0].startswith('**TOTAL')][0]; sub=[x for x in rows if x[0].startswith('**Sub')][0]; con=[x for x in rows if x[0].startswith('**Cont')][0]
T['startup_summary']=tbl(['','Starter','Professional','Full fleet'],[['Equipment and set-up',sub[3].strip('*'),sub[4].strip('*'),sub[5].strip('*')],['10% contingency',con[3].strip('*'),con[4].strip('*'),con[5].strip('*')],['**Total startup cost**',tot[3],tot[4],tot[5]]])+'\n\nThe Conservative and Expected scenarios start at Starter. Expected adds the Professional items at month 13. Ambitious starts at Professional and adds the Full-fleet items at month 13.'
z=M['Summary']; out=[]
hdr=[z.cell(3,c).value for c in range(3,12)]
for rr in range(4,15):
    n=z.cell(rr,2).value
    if not n: continue
    vals=[z.cell(rr,c).value for c in range(3,12)]
    pct='margin' in n
    out.append([n,*[f'{v:.0%}' if pct else e0(v) for v in vals]])
T['fin_summary']=tbl(['EUR ex VAT','Cons Y1','Y2','Y3','Exp Y1','Y2','Y3','Amb Y1','Y2','Y3'],out)
be=None
for rr in range(1,40):
    if z.cell(rr,2).value=='Break-even': be=rr
L=[]
for rr in range(be+2,be+9):
    n=z.cell(rr,2).value; vals=[z.cell(rr,c).value for c in (3,4,5)]
    def fm(v):
        if isinstance(v,str): return v
        if 'margin' in n: return f'{v:.0%}'
        if 'First month' in n: return f'Month {v:.0f}'
        return e0(v)
    L.append([n,*map(fm,vals)])
T['breakeven']=tbl(['Break-even','Conservative','Expected','Ambitious'],L)
md=''
for f in sorted(glob.glob(R+'/content/guide/*.md')):
    md+=open(f).read()+'\n\n'
md=re.sub(r'\{\{table:(\w+)\}\}',lambda m:T[m.group(1)],md)
os.makedirs(R+'/build/out',exist_ok=True); open(R+'/build/out/guide.md','w').write(md); print(len(md.split()))
print(T['samples']); print(T['startup_summary']); print(T['breakeven'])
