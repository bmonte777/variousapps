#!/usr/bin/env python3
import json, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
HERE=os.path.dirname(os.path.abspath(__file__)); B=json.load(open(HERE+'/../brand/brand.json')); NAME=B['name']
OUT=HERE+f'/../deliverables/tools/{NAME}_Startup_and_Financial_Model.xlsx'
F='Arial'; G='0C0D10'; ACC='5B2BFF'
inp=Font(name=F,size=10,color='0000FF'); blk=Font(name=F,size=10); bold=Font(name=F,size=10,bold=True); grn=Font(name=F,size=10,color='008000')
hdr=Font(name=F,size=10,bold=True,color='FFFFFF'); ttl=Font(name=F,size=16,bold=True,color=G); note=Font(name=F,size=9,italic=True,color='555555')
fh=PatternFill('solid',fgColor=G); fy=PatternFill('solid',fgColor='FFFF00'); fs=PatternFill('solid',fgColor='EEF0F4'); ft=PatternFill('solid',fgColor='E8E2FF')
thin=Side(style='thin',color='CCCCCC'); box=Border(left=thin,right=thin,top=thin,bottom=thin)
E0='#,##0" €";(#,##0" €");"-"'; E2='#,##0.00" €";(#,##0.00" €");"-"'; PCT='0.0%;(0.0%);"-"'
wb=Workbook(); s=wb.active; s.title='Start Here'; s.sheet_view.showGridLines=False; s.column_dimensions['A'].width=3; s.column_dimensions['B'].width=115
for i,(t,f) in enumerate([(f'{NAME} startup-cost and financial model',ttl),('All figures EUR excluding VAT. Change blue cells only; everything else is a live formula.',bold),('',blk),('Sheets',bold),('Startup Costs: every item at three build levels, with price, quantity and source.',blk),('Assumptions: job volumes, ticket sizes, margins, overheads for three scenarios.',blk),('36M Conservative, 36M Expected, 36M Ambitious: month-by-month profit and cash.',blk),('Summary: three-year comparison and break-even.',blk),('',blk),('Colour code',bold),('Blue text = input. Black = formula. Green = link to another sheet. Yellow = key assumption to check first.',blk),('',blk),('Honest limits',bold),('Items marked ESTIMATE had no current European price to cite. Prices marked with a seller are that seller\'s listing on 8 November 2026 unless noted, and change often.',blk),('Revenue is a plan, not a forecast from company history: there is no trading record yet. Replace the job counts with your actuals from month 4 onward.',blk)],2):
    c=s.cell(i,2,t); c.font=f; c.alignment=Alignment(wrap_text=True,vertical='top')
def head(ws,row,labels,col=2):
    for i,l in enumerate(labels):
        c=ws.cell(row,col+i,l); c.font=hdr; c.fill=fh; c.alignment=Alignment(wrap_text=True,vertical='center',horizontal='center' if i else 'left'); c.border=box
c=wb.create_sheet('Startup Costs'); c.sheet_view.showGridLines=False
for col,wd in zip('ABCDEFGHIJ',[3,50,13,9,9,9,14,14,14,70]): c.column_dimensions[col].width=wd
c['B1']='Startup costs by build level (EUR ex VAT)'; c['B1'].font=ttl
c['B2']='Quantities are inputs. Set a quantity to 0 to drop an item.'; c['B2'].font=note
head(c,4,['Item','Unit price','Starter qty','Pro qty','Fleet qty','Starter','Professional','Full fleet','Source or basis'])
FX=('FX GBP to EUR, ESTIMATE, 1.15','FX USD to EUR, ESTIMATE, 0.86')
c['K1']=FX[0]; c['L1']=1.15; c['K2']=FX[1]; c['L2']=0.86
for a in ('K1','K2'): c[a].font=note
for a in ('L1','L2'): c[a].font=inp; c[a].fill=fy
c.column_dimensions['K'].width=30
I=[('AIRCRAFT',None,None),
('DJI Matrice 5T, RC Plus 3 Enterprise, 515 W hub, 1 yr Care Plus',7232.77,(1,1,2),'Airclip DE ex VAT, no battery: airclip.de/DJI-Matrice-5T-inkl-12-Monate-DJI-Care-Enterprise-Plus'),
('Matrice 5 battery 215 Wh',426.05,(3,4,8),'Airclip DE ex VAT'),
('DJI AL2 SpotLight','=378.33*$L$1',(0,1,2),'Drone Safe Store GBP 454 inc 20% VAT, converted. ESTIMATE for EU'),
('DJI D-RTK 3 Multifunctional Station',1608.67,(0,1,1),'aio.lv ex VAT; price validity ended Jul 2026, so ESTIMATE'),
('Matrice 400 + Zenmuse L3 + Care + training',20370.25,(0,1,1),'Atyges ES ex VAT: atyges.es/en/tienda/product/pack-matrice-400-zenmuse-l3/'),
('TB100 battery, for M400',1000,(0,2,4),'ESTIMATE; no EU listing found'),
('BS100 battery station',1095.36,(0,1,1),'Megadron PL net, listed sold out'),
('WASHING',None,None),
('ABZ C10 Full Set (C10, 3 batteries, charger, Emlid RS3, tripod)',16900,(1,1,2),'abzdrone.com; VAT status unstated, confirm in written quote'),
('Karcher HD 7/20 G Classic pump','=1263.14/1.23',(1,1,2),'AgriEuro inc VAT, ex VAT at 23% calculated. Needs mains feed'),
('Feed pump and break tank for tank-fed sites',450,(1,1,2),'ESTIMATE. Karcher pump cannot draw from an IBC by itself'),
('ABZ facade and solar wash head + 60 m hose',1400,(1,1,2),'ESTIMATE; included in part in ABZ SET, confirm'),
('Extra C10 batteries',900,(3,3,8),'ESTIMATE; C10 flies about 12.5 min loaded'),
('ABZ C30 with ground unit','=32199*$L$2+12000',(0,0,1),'Dronenerds page metadata USD 32,199, ground unit ESTIMATE. Get EU quote'),
('GROUND SUPPORT',None,None),
('Soft-wash dosing unit, Viton or Santoprene wetted parts',900,(1,1,2),'ESTIMATE'),
('RO and DI pure-water unit',2500,(1,1,2),'ESTIMATE'),
('1000 L IBC with bund and fittings',320,(2,2,4),'ESTIMATE'),
('Inverter generator about 7 kW',3600,(1,1,2),'ESTIMATE; verify against charger load'),
('Used van, about 3.0 t',19000,(1,1,2),'ESTIMATE; check current Standvirtual listings with deductible VAT'),
('Trailer for water and pump',3200,(0,1,2),'ESTIMATE'),
('Site barriers, cones, signs, radios',850,(1,1,2),'ESTIMATE'),
('PPE set, three people',650,(1,1,2),'ESTIMATE'),
('Spill kit, eyewash, first aid, extinguisher',350,(1,1,2),'ESTIMATE'),
('Ground control targets',220,(1,1,2),'ESTIMATE'),
('Spares and hard cases',1500,(1,2,3),'ESTIMATE'),
('SOFTWARE AND IT',None,None),
('DJI Terra, photogrammetry edition',1400,(1,1,1),'Low end of c-drone.fr range EUR 1,400-3,000; ESTIMATE'),
('DJI Terra upgrade for LiDAR',1600,(0,1,1),'Difference to top of same range; ESTIMATE'),
('Processing workstation',3500,(0,1,2),'ESTIMATE. Starter uses existing PC'),
('TRAINING',None,None),
('A2 and STS full course, per person',980,(2,2,4),'Airclip DE ex VAT'),
('Thermography BINDT drone course','=2295/1.2*$L$1',(1,1,2),'iRed UK GBP 2,295 inc VAT; ex VAT and FX calculated'),
('Soft-wash course, per person','=195*$L$1',(2,2,4),'BWCA SW5 GBP 195 ex VAT'),
('Photogrammetry course',400,(1,1,2),'IPVC, EUR 200 grant on completion not deducted'),
('Working at height and first aid, per person',180,(2,3,5),'ESTIMATE'),
('COMPANY AND LAUNCH',None,None),
('Company set-up and accountant onboarding',500,(1,1,1),'ESTIMATE'),
('Operational authorisation preparation and test flights',1500,(1,1,1),'ESTIMATE. Manual is in this package; time and test flights are not'),
('Insurance, first year',3400,(1,1,2),'ESTIMATE. Get quotes; needs chemical and third-party cover'),
('Domain, hosting, email, first year',220,(1,1,1),'ESTIMATE'),
('Vehicle graphics',900,(1,1,2),'ESTIMATE'),
('Launch marketing',1500,(1,2,3),'ESTIMATE')]
r=5; rows=[]
for it in I:
    if it[1] is None:
        for col in 'BCDEFGHIJ': c[f'{col}{r}'].fill=fs
        c[f'B{r}']=it[0]; c[f'B{r}'].font=bold; r+=1; continue
    n,p,q,src=it
    c[f'B{r}']=n; c[f'B{r}'].font=blk
    x=c[f'C{r}']; x.value=p; x.font=inp; x.number_format=E2
    for col,v in zip('DEF',q):
        y=c[f'{col}{r}']; y.value=v; y.font=inp; y.alignment=Alignment(horizontal='center')
    for col,qc in zip('GHI','DEF'):
        y=c[f'{col}{r}']; y.value=f'=$C{r}*{qc}{r}'; y.font=blk; y.number_format=E0
    z=c[f'J{r}']; z.value=src; z.font=note
    for col in 'BCDEFGHI': c[f'{col}{r}'].border=box
    rows.append(r); r+=1
first,last=5,r-1
c[f'B{r}']='Subtotal, equipment and set-up'; c[f'B{r}'].font=bold
for col in 'GHI':
    c[f'{col}{r}']=f'=SUM({col}{first}:{col}{last})'; c[f'{col}{r}'].font=bold; c[f'{col}{r}'].number_format=E0; c[f'{col}{r}'].fill=ft
SUBT=r; r+=1
c[f'B{r}']='Contingency'; c[f'C{r}']=.1; c[f'C{r}'].font=inp; c[f'C{r}'].number_format='0%'; c[f'C{r}'].fill=fy
for col in 'GHI':
    c[f'{col}{r}']=f'={col}{SUBT}*$C{r}'; c[f'{col}{r}'].number_format=E0; c[f'{col}{r}'].font=blk
CONT=r; r+=1
c[f'B{r}']='TOTAL STARTUP COST'; c[f'B{r}'].font=bold
for col in 'GHI':
    c[f'{col}{r}']=f'={col}{SUBT}+{col}{CONT}'; c[f'{col}{r}'].font=bold; c[f'{col}{r}'].number_format=E0; c[f'{col}{r}'].fill=ft
TOTAL=r
c.freeze_panes='C5'
# Assumptions
a=wb.create_sheet('Assumptions'); a.sheet_view.showGridLines=False
for col,wd in zip('ABCDEFGHIJK',[3,46,13,13,13,13,13,13,13,13,13]): a.column_dimensions[col].width=wd
a['B1']='Scenario assumptions (all ESTIMATES until you have actuals)'; a['B1'].font=ttl
head(a,3,['','Conservative Y1','Y2','Y3','Expected Y1','Y2','Y3','Ambitious Y1','Y2','Y3'])
V=[('Washing jobs per month',[2,3,4,3,5,7,5,8,10],'0.0'),('Inspection jobs per month',[1,2,3,2,4,6,3,6,8],'0.0'),('Survey jobs per month',[1,1.5,2,2,3,4,3,5,6],'0.0'),('Average washing job',[2200,2300,2400,2300,2500,2700,2500,2800,3000],E0),('Average inspection job',[1000,1050,1100,1050,1150,1250,1150,1300,1400],E0),('Average survey job',[1500,1600,1700,1600,1800,2000,1800,2100,2400],E0),('Washing direct cost share',[.46,.45,.44,.44,.42,.41,.43,.41,.40],'0%'),('Inspection direct cost share',[.52,.50,.49,.50,.48,.46,.49,.47,.45],'0%'),('Survey direct cost share',[.44,.42,.41,.42,.40,.38,.41,.39,.37],'0%'),('Overhead per month',[2600,3000,3400,3200,4800,6500,4200,8500,14000],E0),('Founder pay per month',[0,1200,1800,1500,2500,3200,2500,3500,4500],E0)]
for i,(l,vals,fm) in enumerate(V,4):
    a.cell(i,2,l).font=blk; a.cell(i,2).border=box
    for j,v in enumerate(vals):
        x=a.cell(i,3+j,v); x.font=inp; x.number_format=fm; x.border=box
ROW={l:i for i,(l,_,_) in enumerate(V,4)}
y=4+len(V)+1
head(a,y,['Capital','Conservative','Expected','Ambitious'])
a.cell(y+1,2,'Starting capital spend').font=blk; a.cell(y+2,2,'Later upgrade spend').font=blk; a.cell(y+3,2,'Upgrade month').font=blk; a.cell(y+4,2,'Owner cash injected at start').font=blk; a.cell(y+5,2,'Depreciation period, months').font=blk
sc=f"'Startup Costs'!"
caps=[(f"={sc}G{TOTAL}",0,0,None),(f"={sc}G{TOTAL}",f"={sc}H{TOTAL}-{sc}G{TOTAL}",13,None),(f"={sc}H{TOTAL}",f"={sc}I{TOTAL}-{sc}H{TOTAL}",13,None)]
for k,(c0,u,m,_) in enumerate(caps):
    col=3+k
    x=a.cell(y+1,col,c0); x.font=grn; x.number_format=E0
    x=a.cell(y+2,col,u); x.font=grn if isinstance(u,str) else inp; x.number_format=E0
    x=a.cell(y+3,col,m); x.font=inp
    x=a.cell(y+4,col,f"={a.cell(y+1,col).coordinate}*{[1.25,1.25,1.4][k]}"); x.font=blk; x.number_format=E0; x.fill=fy
    x=a.cell(y+5,col,48); x.font=inp
CAPY=y
a.cell(y+7,2,'Seasonality, month 1 to 12 (index, 1 = average)').font=bold
SEAS=[.65,.7,.95,1.1,1.25,1.3,1.25,1.05,1.15,1.05,.85,.7]
head(a,y+8,['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],col=3)
for j,v in enumerate(SEAS):
    x=a.cell(y+9,3+j,v); x.font=inp; x.number_format='0.00'
a.cell(y+9,2,'Index').font=blk
a.column_dimensions['L'].width=9;a.column_dimensions['M'].width=9;a.column_dimensions['N'].width=9
SEASR=y+9
a.cell(y+11,2,'First-year ramp: share of steady job count reached by month 1 to 6, then 100%').font=bold
RAMP=[.25,.4,.55,.7,.85,1.0]
head(a,y+12,['M1','M2','M3','M4','M5','M6'],col=3)
for j,v in enumerate(RAMP):
    x=a.cell(y+13,3+j,v); x.font=inp; x.number_format='0%'
a.cell(y+13,2,'Share').font=blk
RAMPR=y+13
a.cell(y+15,2,'Start month of the business (1 = Jan, 3 = Mar)').font=blk; x=a.cell(y+15,3,3); x.font=inp; x.fill=fy; STARTR=y+15
# 36-month sheets
def monthly(name,k):
    w=wb.create_sheet(name); w.sheet_view.showGridLines=False; w.column_dimensions['A'].width=3; w.column_dimensions['B'].width=34
    w['B1']=f'{name}: month by month (EUR ex VAT)'; w['B1'].font=ttl
    lab=['Month','Year','Calendar month','Seasonality','Ramp','Jobs: washing','Jobs: inspection','Jobs: survey','Revenue: washing','Revenue: inspection','Revenue: survey','REVENUE','Direct costs','GROSS PROFIT','Overhead','Founder pay','EBITDA','Depreciation','OPERATING PROFIT','Capital spend','NET CASH FLOW','CASH BALANCE']
    R={l:4+i for i,l in enumerate(lab)}
    for l,rw in R.items():
        c1=w.cell(rw,2,l); c1.font=bold if l.isupper() else blk; c1.border=box
    from openpyxl.utils import get_column_letter as L
    capcol=L(3+k); a0=3+3*k
    A="Assumptions!"
    for m in range(1,37):
        col=L(2+m); w.column_dimensions[col].width=11; pv=L(1+m)
        def put(l,f,fm=E0,fnt=blk):
            x=w[f'{col}{R[l]}']; x.value=f; x.number_format=fm; x.font=fnt; x.border=box
        put('Month',m,'0',bold); w[f'{col}{R["Month"]}'].fill=fh; w[f'{col}{R["Month"]}'].font=hdr
        put('Year',f"=ROUNDUP({col}{R['Month']}/12,0)",'0')
        put('Calendar month',f"=MOD({A}$C${STARTR}+{col}{R['Month']}-2,12)+1",'0')
        put('Seasonality',f"=INDEX({A}$C${SEASR}:$N${SEASR},{col}{R['Calendar month']})",'0.00',grn)
        put('Ramp',f"=IF({col}{R['Month']}<=6,INDEX({A}$C${RAMPR}:$H${RAMPR},{col}{R['Month']}),1)",'0%',grn)
        ass=lambda lbl: f"INDEX({A}${L(a0)}${ROW[lbl]}:${L(a0+2)}${ROW[lbl]},{col}{R['Year']})"
        for j,(job,lbl,tk,cost) in enumerate([('Jobs: washing','Washing jobs per month','Average washing job','Washing direct cost share'),('Jobs: inspection','Inspection jobs per month','Average inspection job','Inspection direct cost share'),('Jobs: survey','Survey jobs per month','Average survey job','Survey direct cost share')]):
            put(job,f"={ass(lbl)}*{col}{R['Seasonality']}*{col}{R['Ramp']}",'0.0',grn)
            rev=['Revenue: washing','Revenue: inspection','Revenue: survey'][j]
            put(rev,f"={col}{R[job]}*{ass(tk)}")
        put('REVENUE',f"=SUM({col}{R['Revenue: washing']}:{col}{R['Revenue: survey']})",E0,bold)
        put('Direct costs',f"={col}{R['Revenue: washing']}*{ass('Washing direct cost share')}+{col}{R['Revenue: inspection']}*{ass('Inspection direct cost share')}+{col}{R['Revenue: survey']}*{ass('Survey direct cost share')}")
        put('GROSS PROFIT',f"={col}{R['REVENUE']}-{col}{R['Direct costs']}",E0,bold)
        put('Overhead',f"={ass('Overhead per month')}")
        put('Founder pay',f"={ass('Founder pay per month')}")
        put('EBITDA',f"={col}{R['GROSS PROFIT']}-{col}{R['Overhead']}-{col}{R['Founder pay']}",E0,bold)
        dep=f"{A}${capcol}${CAPY+5}"
        put('Depreciation',f"={A}${capcol}${CAPY+1}/{dep}+IF({col}{R['Month']}>={A}${capcol}${CAPY+3},{A}${capcol}${CAPY+2}/{dep},0)")
        put('OPERATING PROFIT',f"={col}{R['EBITDA']}-{col}{R['Depreciation']}",E0,bold)
        put('Capital spend',f"=IF({col}{R['Month']}=1,{A}${capcol}${CAPY+1},0)+IF({col}{R['Month']}={A}${capcol}${CAPY+3},{A}${capcol}${CAPY+2},0)")
        put('NET CASH FLOW',f"={col}{R['EBITDA']}-{col}{R['Capital spend']}",E0,bold)
        prev=f"{A}${capcol}${CAPY+4}" if m==1 else f"{pv}{R['CASH BALANCE']}"
        put('CASH BALANCE',f"={prev}+{col}{R['NET CASH FLOW']}",E0,bold)
    w.freeze_panes='C5'; return R
RS={}
for k,n in enumerate(['36M Conservative','36M Expected','36M Ambitious']): RS[n]=monthly(n,k)
# Summary
z=wb.create_sheet('Summary'); z.sheet_view.showGridLines=False
for col,wd in zip('ABCDEFGHIJK',[3,40,14,14,14,14,14,14,14,14,14]): z.column_dimensions[col].width=wd
z['B1']='Three-year summary (EUR ex VAT)'; z['B1'].font=ttl
head(z,3,['','Conservative Y1','Y2','Y3','Expected Y1','Y2','Y3','Ambitious Y1','Y2','Y3'])
from openpyxl.utils import get_column_letter as L
ROWS=[('REVENUE','Revenue',E0),('GROSS PROFIT','Gross profit',E0),('Overhead','Overhead',E0),('Founder pay','Founder pay',E0),('EBITDA','EBITDA',E0),('OPERATING PROFIT','Operating profit',E0),('Capital spend','Capital spend',E0),('NET CASH FLOW','Net cash flow',E0)]
SH=list(RS)
for i,(key,lab,fm) in enumerate(ROWS,4):
    z.cell(i,2,lab).font=bold if key.isupper() else blk; z.cell(i,2).border=box
    for k,n in enumerate(SH):
        R=RS[n]
        for yr in range(3):
            c1=L(3+12*yr); c2=L(14+12*yr)
            x=z.cell(i,3+3*k+yr,f"=SUM('{n}'!{c1}{R[key]}:{c2}{R[key]})"); x.number_format=fm; x.font=grn; x.border=box
m=4+len(ROWS)
z.cell(m,2,'Gross margin').font=blk; z.cell(m,2).border=box
z.cell(m+1,2,'EBITDA margin').font=blk; z.cell(m+1,2).border=box
z.cell(m+2,2,'Year-end cash').font=bold; z.cell(m+2,2).border=box
for k,n in enumerate(SH):
    R=RS[n]
    for yr in range(3):
        col=L(3+3*k+yr)
        x=z[f'{col}{m}']; x.value=f"=IF({col}4>0,{col}5/{col}4,0)"; x.number_format=PCT; x.font=blk; x.border=box
        x=z[f'{col}{m+1}']; x.value=f"=IF({col}4>0,{col}8/{col}4,0)"; x.number_format=PCT; x.font=blk; x.border=box
        x=z[f'{col}{m+2}']; x.value=f"='{n}'!{L(14+12*yr)}{R['CASH BALANCE']}"; x.number_format=E0; x.font=grn; x.border=box
b=m+4
z.cell(b,2,'Break-even').font=Font(name=F,size=12,bold=True,color=ACC)
head(z,b+1,['','Conservative','Expected','Ambitious'])
L2=['Y1 monthly fixed cost','Y1 gross margin','Revenue needed per month to cover fixed costs','Y1 average monthly revenue','Lowest cash balance','First month with positive EBITDA in 3 months running','Total startup spend']
for i,l in enumerate(L2):
    z.cell(b+2+i,2,l).font=blk; z.cell(b+2+i,2).border=box
for k,n in enumerate(SH):
    R=RS[n]; col=L(3+k); sc0=L(3+3*k)
    A='Assumptions!'
    ff=z[f'{col}{b+2}']; ff.value=f"={A}{L(3+3*k)}{ROW['Overhead per month']}+{A}{L(3+3*k)}{ROW['Founder pay per month']}"; ff.number_format=E0; ff.font=grn
    x=z[f'{col}{b+3}']; x.value=f"={sc0}{m}"; x.number_format=PCT; x.font=blk
    x=z[f'{col}{b+4}']; x.value=f"=IF({col}{b+3}>0,{col}{b+2}/{col}{b+3},0)"; x.number_format=E0; x.font=bold; x.fill=ft
    x=z[f'{col}{b+5}']; x.value=f"={sc0}4/12"; x.number_format=E0; x.font=blk
    x=z[f'{col}{b+6}']; x.value=f"=MIN('{n}'!C{R['CASH BALANCE']}:AL{R['CASH BALANCE']})"; x.number_format=E0; x.font=grn
    e=R['EBITDA']
    arr="+".join([])
    x=z[f'{col}{b+7}']
    x.value=f"=IFERROR(MATCH(3,INDEX(('{n}'!C{e}:AJ{e}>0)+('{n}'!D{e}:AK{e}>0)+('{n}'!E{e}:AL{e}>0),0),0),\"not reached\")"; x.number_format='0'; x.font=blk
    x=z[f'{col}{b+8}']; x.value=f"={A}{col}{CAPY+1}+{A}{col}{CAPY+2}"; x.number_format=E0; x.font=grn
    for q in range(2,9): z[f'{col}{b+q}'].border=box
wb.move_sheet('Summary',offset=-(len(wb.sheetnames)-2))
wb.save(OUT); print(OUT)
