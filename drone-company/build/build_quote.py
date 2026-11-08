#!/usr/bin/env python3
"""Builds the Vectrotor quote calculator. Name comes from brand/brand.json."""
import json, os
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
HERE=os.path.dirname(os.path.abspath(__file__)); B=json.load(open(HERE+'/../brand/brand.json')); NAME=B['name']
OUT=HERE+f'/../deliverables/tools/{NAME}_Quote_Calculator.xlsx'
F='Arial'; G='0C0D10'; ACC='5B2BFF'
inp=Font(name=F,size=10,color='0000FF'); blk=Font(name=F,size=10); bold=Font(name=F,size=10,bold=True); grn=Font(name=F,size=10,color='008000')
hdr=Font(name=F,size=10,bold=True,color='FFFFFF'); ttl=Font(name=F,size=16,bold=True,color=G); note=Font(name=F,size=9,italic=True,color='555555')
fh=PatternFill('solid',fgColor=G); fy=PatternFill('solid',fgColor='FFFF00'); fs=PatternFill('solid',fgColor='EEF0F4'); ft=PatternFill('solid',fgColor='E8E2FF')
thin=Side(style='thin',color='CCCCCC'); box=Border(left=thin,right=thin,top=thin,bottom=thin)
EUR='#,##0.00" €";(#,##0.00" €");"-"'; E0='#,##0" €";(#,##0" €");"-"'; PCT='0.0%;(0.0%);"-"'
wb=Workbook()
# ---- Start
s=wb.active; s.title='Start Here'; s.sheet_view.showGridLines=False; s.column_dimensions['A'].width=3; s.column_dimensions['B'].width=112
rows=[(f'{NAME} quote calculator',ttl),('All prices in EUR excluding VAT. Change only blue cells. Every other number is a live formula.',bold),('',blk),
('How to use it',bold),
('1. Open Washing Quote, Inspection Quote or Survey Quote.',blk),
('2. Each sheet has three worked samples (columns C to E) and one column for your own job (column F, yellow).',blk),
('3. Pick the region, service and options from the drop-down lists in column F, then type the quantity. The price and margin update at once.',blk),
('4. To change your price book, edit the blue cells on the Rates sheet. Every quote follows.',blk),('',blk),
('Colour code',bold),('Blue text = an input you can change.',inp),('Black text = formula. Do not overwrite.',blk),('Green text = pulled from the Rates sheet.',grn),('Yellow cell = the column to fill in for a real job.',blk),('',blk),
('About the numbers',bold),
('Rates and production figures are ESTIMATES built from the market data in the Company Guide. No drone-washing company in Portugal publishes prices, so test them on your first ten jobs and adjust.',blk),
('Production rates are deliberately below manufacturer claims, because those exclude battery swaps, hose moves, refills and wind holds.',blk),
('Sources for the benchmarks are on the Rates sheet.',blk)]
for i,(t,f) in enumerate(rows,2):
    c=s.cell(i,2,t); c.font=f; c.alignment=Alignment(wrap_text=True,vertical='top')
# ---- Rates
r=wb.create_sheet('Rates'); r.sheet_view.showGridLines=False
for col,w in zip('ABCDEFGH',[3,40,14,14,14,14,14,60]): r.column_dimensions[col].width=w
def head(ws,row,labels,col=2):
    for i,l in enumerate(labels):
        c=ws.cell(row,col+i,l); c.font=hdr; c.fill=fh; c.alignment=Alignment(wrap_text=True,vertical='center',horizontal='center' if i else 'left'); c.border=box
def title(ws,row,t,col=2):
    c=ws.cell(row,col,t); c.font=Font(name=F,size=12,bold=True,color=ACC)
r['B1']='Rates and assumptions (EUR ex VAT, Portugal base)'; r['B1'].font=ttl
title(r,3,'Regions'); head(r,4,['Region','Price factor','VAT rate','Min call-out factor'])
REG=[('Portugal and Iberia',1.00,.23,1.00),('Western Europe',1.45,.21,1.40),('DACH and Nordics',1.75,.20,1.70),('Central and Eastern Europe',0.85,.23,0.85)]
for i,x in enumerate(REG,5):
    for j,v in enumerate(x):
        c=r.cell(i,2+j,v); c.font=inp if j else blk; c.border=box
    r.cell(i,3).number_format='0.00'; r.cell(i,4).number_format='0%'; r.cell(i,5).number_format='0.00'
r['H5']='ESTIMATE. Factors from Habitissimo PT and Hausjournal DE facade-cleaning ranges. VAT shown is typical for the region; set yours per job.'; r['H5'].font=note; r['H5'].alignment=Alignment(wrap_text=True,vertical='top')
title(r,10,'Commercial settings')
SET=[('Minimum call-out, washing',950,E0,'ESTIMATE. Covers crew, van, set-up for a half day.'),('Minimum call-out, inspection and survey',450,E0,'ESTIMATE.'),('Mobilisation fee, washing',180,E0,'ESTIMATE. Charged on every washing job.'),('Mobilisation fee, inspection and survey',80,E0,'ESTIMATE.'),('Free radius (km one way)',30,'0','Distance above this is charged.'),('Charge per km beyond free radius',0.60,EUR,'Return km, per site day.'),('Own vehicle cost per km',0.36,EUR,'ESTIMATE. Fuel, tyres, wear.'),('Field crew cost per hour, washing',62,EUR,'ESTIMATE, fully loaded. Pilot 28, observer 18, ground/hose 16.'),('Field crew cost per hour, data',46,EUR,'ESTIMATE, fully loaded. Pilot 28, observer 18.'),('Processing and report cost per hour',30,EUR,'ESTIMATE.'),('Equipment cost per hour, washing',55,EUR,'ESTIMATE. Amortisation, batteries, repairs.'),('Equipment cost per hour, data',28,EUR,'ESTIMATE.'),('Set-up and pack-down hours per site',2,'0.0','Barriers, briefing, test patch, hose run, pack-down.'),('Productive hours per site day',7,'0.0',''),('Scaffold rental and erection, per m2 facade',9,EUR,'ESTIMATE. Hausjournal example about 7 EUR/m2 in Germany; PT assembly EUR 800-1,500 per job (Habitissimo).'),('Manual clean from scaffold, per m2',5,EUR,'Low end of PT range EUR 3-20/m2 (Habitissimo).'),('Rope access clean, per m2',11,EUR,'ESTIMATE.'),('Lift hire per day, with operator cost',420,E0,'ESTIMATE.'),('Lift productive m2 per day',220,'0','ESTIMATE.')]
SETROW={}
for i,(l,v,fm,n) in enumerate(SET,11):
    r.cell(i,2,l).font=blk; c=r.cell(i,3,v); c.font=inp; c.number_format=fm; c.border=box; m=r.cell(i,8,n); m.font=note; m.alignment=Alignment(wrap_text=True,vertical='top'); SETROW[l]=f"Rates!$C${i}"
def S(k): return SETROW[k]
y=11+len(SET)+1
title(r,y,'Washing price book'); head(r,y+1,['Surface','Base price per unit','Planning output per hour','Chemistry per unit','Unit'])
WASH=[('Render facade, light soiling',3.80,125,.18,'m2'),('Render facade, heavy algae',5.50,75,.35,'m2'),('ETICS facade, low pressure only',5.80,75,.30,'m2'),('Limestone or natural stone',8.50,50,.45,'m2'),('Glazed ceramic tile',4.60,90,.25,'m2'),('Glass, pure water',3.60,85,.04,'m2'),('Metal cladding',2.90,180,.15,'m2'),('Roof tiles, biocide wash',5.20,105,.40,'m2'),('Industrial metal roof',2.40,220,.12,'m2'),('Greenhouse',0.70,800,.04,'m2'),('Solar panel, about 2 m2 each',5.20,55,.05,'panel'),('Tank or silo',4.20,100,.20,'m2')]
W0=y+2
for i,x in enumerate(WASH,W0):
    for j,v in enumerate(x):
        c=r.cell(i,2+j,v); c.font=inp if 0<j<4 else blk; c.border=box
    r.cell(i,3).number_format=EUR; r.cell(i,5).number_format=EUR
W1=W0+len(WASH)-1; y=W1+2
title(r,y,'Washing multipliers'); head(r,y+1,['Soil level','Factor']); SOIL=[('Light',1.0),('Medium',1.25),('Heavy',1.6)]
S0=y+2
for i,x in enumerate(SOIL,S0):
    r.cell(i,2,x[0]).font=blk; c=r.cell(i,3,x[1]); c.font=inp; c.number_format='0.00'; c.border=box
S1=S0+2; y=S1+1
head(r,y,['Working height','Factor']); HEI=[('Under 15 m',1.0),('15 to 30 m',1.12),('30 to 60 m',1.28)]
H0=y+1
for i,x in enumerate(HEI,H0):
    r.cell(i,2,x[0]).font=blk; c=r.cell(i,3,x[1]); c.font=inp; c.number_format='0.00'; c.border=box
H1=H0+2; y=H1+1
head(r,y,['Site access','Factor']); ACCS=[('Open',1.0),('Tight',1.15),('Difficult',1.3)]
A0=y+1
for i,x in enumerate(ACCS,A0):
    r.cell(i,2,x[0]).font=blk; c=r.cell(i,3,x[1]); c.font=inp; c.number_format='0.00'; c.border=box
A1=A0+2; y=A1+1
head(r,y,['Volume from (units)','Discount']); VOL=[(0,0),(1000,.05),(2500,.08),(5000,.12),(10000,.15)]
V0=y+1
for i,x in enumerate(VOL,V0):
    for j,v in enumerate(x):
        c=r.cell(i,2+j,v); c.font=inp; c.border=box
    r.cell(i,3).number_format='0%'
V1=V0+len(VOL)-1; y=V1+2
title(r,y,'Inspection price book'); head(r,y+1,['Service','Base price per unit','Minimum','Flight hours per unit','Report hours per unit','Unit'])
INS=[('Roof inspection',320,320,1.5,2,'building'),('Facade inspection',420,450,2,3,'1000 m2'),('Solar thermography',230,650,.8,1.5,'MWp'),('Telecom tower',480,480,1.5,3,'tower'),('Wind turbine',850,850,2.5,4,'turbine'),('Bridge',900,900,3,6,'span'),('Industrial asset, day rate',1450,1450,6,2,'day'),('Insurance claim survey',390,390,1.5,2.5,'claim')]
I0=y+2
for i,x in enumerate(INS,I0):
    for j,v in enumerate(x):
        c=r.cell(i,2+j,v); c.font=inp if 0<j<5 else blk; c.border=box
    r.cell(i,3).number_format=EUR; r.cell(i,4).number_format=EUR
I1=I0+len(INS)-1
r.cell(I0,8,'Benchmarks: UK solar under 5 MW GBP 800-2,500; 10 MW+ GBP 2,500-6,000+ (Drone Assisted, Jul 2026). Romania about RON 800/MW (proxydrone.eu).').font=note; r.cell(I0,8).alignment=Alignment(wrap_text=True,vertical='top')
y=I1+2
title(r,y,'Survey price book'); head(r,y+1,['Primary deliverable','Base price per unit','Minimum','Flight hours per unit','Processing hours per unit','Unit'])
SUR=[('Orthomosaic',28,590,.06,.10,'ha'),('3D model',55,890,.10,.30,'ha'),('Photogrammetric point cloud',38,690,.08,.16,'ha'),('LiDAR point cloud (needs M400 + L3)',62,1500,.08,.35,'ha'),('Stockpile volumes',190,450,.6,1.2,'stockpile'),('Progress monitoring visit',480,480,1.5,3,'visit')]
U0=y+2
for i,x in enumerate(SUR,U0):
    for j,v in enumerate(x):
        c=r.cell(i,2+j,v); c.font=inp if 0<j<5 else blk; c.border=box
    r.cell(i,3).number_format=EUR; r.cell(i,4).number_format=EUR
U1=U0+len(SUR)-1; y=U1+2
head(r,y,['Survey add-on','Price per ha or fixed','Basis'])
ADD=[('DSM and DTM',14,'per ha'),('Contours',10,'per ha'),('Ground control set',240,'fixed')]
D0=y+1
for i,x in enumerate(ADD,D0):
    for j,v in enumerate(x):
        c=r.cell(i,2+j,v); c.font=inp if j==1 else blk; c.border=box
    r.cell(i,3).number_format=EUR
y=D0+4
title(r,y,'Source links')
for i,t in enumerate(['https://www.habitissimo.pt/orcamentos/limpeza-de-fachadas','https://www.hausjournal.net/fassadenreinigung-kosten','https://droneassisted.co.uk/blog/thermal-drone-survey-cost','https://proxydrone.eu/en/services/solar-panel-inspection','https://lucidbots.com/blog/drone-cleaning-pricing-per-square-foot'],y+1):
    r.cell(i,2,t).font=note
RG=f"Rates!$B$5:$B$8"
def lk(col,tbl0,tbl1,key): return f"INDEX(Rates!${col}${tbl0}:${col}${tbl1},MATCH({key},Rates!$B${tbl0}:$B${tbl1},0))"
def sheet(name,subtitle):
    w=wb.create_sheet(name); w.sheet_view.showGridLines=False
    for col,wd in zip('ABCDEF',[3,44,24,24,24,24]): w.column_dimensions[col].width=wd
    w['B1']=name; w['B1'].font=ttl; w['B2']=subtitle; w['B2'].font=note
    head(w,4,['','Sample A','Sample B','Sample C','YOUR JOB'])
    w.freeze_panes='C5'; return w
def dv(w,f,cells):
    d=DataValidation(type='list',formula1=f,allow_blank=False); w.add_data_validation(d); d.add(cells)
COLS='CDEF'
def row(w,n,label,vals=None,fm=None,formula=None,font=None,boldrow=False,fill=None):
    c=w.cell(n,2,label); c.font=bold if boldrow else blk; c.border=box
    if fill: c.fill=fill
    for k,col in enumerate(COLS):
        cell=w[f'{col}{n}']
        if vals is not None:
            cell.value=vals[k]; cell.font=inp
            if col=='F': cell.fill=fy
        else:
            cell.value='='+formula.replace('{c}',col); cell.font=font or (bold if boldrow else blk)
        if fm: cell.number_format=fm
        cell.border=box; cell.alignment=Alignment(horizontal='right')
        if fill and col!='F' or (fill and vals is None): cell.fill=fill
def sect(w,n,t):
    for col in 'BCDEF': w[f'{col}{n}'].fill=fs
    w.cell(n,2,t).font=bold
# ---- Washing
w=sheet('Washing Quote','Change only the yellow column. Prices EUR ex VAT.')
sect(w,5,'Job inputs')
row(w,6,'Region',['Portugal and Iberia','Portugal and Iberia','Western Europe','Portugal and Iberia'])
row(w,7,'Surface',['Render facade, heavy algae','Glazed ceramic tile','Solar panel, about 2 m2 each','Render facade, light soiling'])
row(w,8,'Quantity (m2 or panels)',[1200,420,600,500],fm='#,##0')
row(w,9,'Soil level',['Heavy','Light','Medium','Medium'])
row(w,10,'Working height',['15 to 30 m','Under 15 m','Under 15 m','Under 15 m'])
row(w,11,'Site access',['Tight','Open','Open','Open'])
row(w,12,'Distance one way (km)',[20,55,40,20],fm='0')
row(w,13,'Retainer discount',[0,.05,0,0],fm='0%')
for rng,f in [('C6:F6',f"={RG}"),('C7:F7',f"=Rates!$B${W0}:$B${W1}"),('C9:F9',f"=Rates!$B${S0}:$B${S1}"),('C10:F10',f"=Rates!$B${H0}:$B${H1}"),('C11:F11',f"=Rates!$B${A0}:$B${A1}")]: dv(w,f,rng)
sect(w,15,'Price build-up')
row(w,16,'Base rate per unit',formula=lk('C',W0,W1,'{c}7'),fm=EUR,font=grn)
row(w,17,'Region factor',formula="INDEX(Rates!$C$5:$C$8,MATCH({c}6,Rates!$B$5:$B$8,0))",fm='0.00',font=grn)
row(w,18,'Soil factor',formula=lk('C',S0,S1,'{c}9'),fm='0.00',font=grn)
row(w,19,'Height factor',formula=lk('C',H0,H1,'{c}10'),fm='0.00',font=grn)
row(w,20,'Access factor',formula=lk('C',A0,A1,'{c}11'),fm='0.00',font=grn)
row(w,21,'Volume discount',formula=f"LOOKUP({{c}}8,Rates!$B${V0}:$B${V1},Rates!$C${V0}:$C${V1})",fm='0%',font=grn)
row(w,22,'Service price before discounts',formula="{c}8*{c}16*{c}17*{c}18*{c}19*{c}20",fm=EUR)
row(w,23,'Discounts',formula="-{c}22*(1-(1-{c}21)*(1-{c}13))",fm=EUR)
row(w,24,'Mobilisation',formula=f"{S('Mobilisation fee, washing')}*{{c}}17",fm=EUR)
row(w,25,'Site days',formula=f"MAX(1,ROUNDUP({{c}}35/{S('Productive hours per site day')},0))",fm='0')
row(w,26,'Distance charge',formula=f"MAX(0,{{c}}12-{S('Free radius (km one way)')})*2*{{c}}25*{S('Charge per km beyond free radius')}",fm=EUR)
row(w,27,'Calculated total',formula="{c}22+{c}23+{c}24+{c}26",fm=EUR)
row(w,28,'Minimum call-out',formula=f"{S('Minimum call-out, washing')}*INDEX(Rates!$E$5:$E$8,MATCH({{c}}6,Rates!$B$5:$B$8,0))",fm=EUR)
row(w,29,'QUOTE, EUR ex VAT',formula="ROUND(MAX({c}27,{c}28),0)",fm=E0,boldrow=True,fill=ft)
row(w,30,'VAT',formula="{c}29*INDEX(Rates!$D$5:$D$8,MATCH({c}6,Rates!$B$5:$B$8,0))",fm=EUR)
row(w,31,'Total including VAT',formula="{c}29+{c}30",fm=EUR)
row(w,32,'Effective price per unit',formula="IF({c}8>0,{c}29/{c}8,0)",fm=EUR)
sect(w,34,'Cost and margin')
row(w,35,'Site hours',formula=f"{{c}}8/{lk('D',W0,W1,'{c}7')}*{{c}}18*{{c}}20+{S('Set-up and pack-down hours per site')}",fm='0.0')
row(w,36,'Crew cost',formula=f"{{c}}35*{S('Field crew cost per hour, washing')}",fm=EUR)
row(w,37,'Equipment cost',formula=f"{{c}}35*{S('Equipment cost per hour, washing')}",fm=EUR)
row(w,38,'Chemistry',formula=f"{{c}}8*{lk('E',W0,W1,'{c}7')}*{{c}}18",fm=EUR)
row(w,39,'Vehicle',formula=f"{{c}}12*2*{{c}}25*{S('Own vehicle cost per km')}",fm=EUR)
row(w,40,'Total direct cost',formula="SUM({c}36:{c}39)",fm=EUR,boldrow=True)
row(w,41,'Gross margin',formula="{c}29-{c}40",fm=EUR)
row(w,42,'Gross margin %',formula="IF({c}29>0,{c}41/{c}29,0)",fm=PCT,boldrow=True)
sect(w,44,'What the alternatives would cost the client (facades and glass)')
row(w,45,'Scaffold and manual clean',formula=f"{{c}}8*({S('Scaffold rental and erection, per m2 facade')}+{S('Manual clean from scaffold, per m2')})*{{c}}17",fm=E0)
row(w,46,'Rope access',formula=f"{{c}}8*{S('Rope access clean, per m2')}*{{c}}17",fm=E0)
row(w,47,'Lift and crew',formula=f"ROUNDUP({{c}}8/{S('Lift productive m2 per day')},0)*{S('Lift hire per day, with operator cost')}*{{c}}17",fm=E0)
row(w,48,'Saving against scaffold',formula="IF({c}45>0,1-{c}29/{c}45,0)",fm=PCT,boldrow=True)
# ---- Inspection
w=sheet('Inspection Quote','Change only the yellow column. Prices EUR ex VAT.')
sect(w,5,'Job inputs')
row(w,6,'Region',['Portugal and Iberia','Portugal and Iberia','DACH and Nordics','Portugal and Iberia'])
row(w,7,'Service',['Solar thermography','Roof inspection','Wind turbine','Facade inspection'])
row(w,8,'Quantity (see unit below)',[12,4,6,3],fm='#,##0.0')
row(w,9,'Distance one way (km)',[140,18,60,20],fm='0')
row(w,10,'Retainer discount',[0,.1,.05,0],fm='0%')
dv(w,f"={RG}",'C6:F6'); dv(w,f"=Rates!$B${I0}:$B${I1}",'C7:F7')
row(w,11,'Unit',formula=lk('G',I0,I1,'{c}7'),font=grn)
sect(w,13,'Price build-up')
row(w,14,'Base rate per unit',formula=lk('C',I0,I1,'{c}7'),fm=EUR,font=grn)
row(w,15,'Region factor',formula="INDEX(Rates!$C$5:$C$8,MATCH({c}6,Rates!$B$5:$B$8,0))",fm='0.00',font=grn)
row(w,16,'Service price',formula="{c}8*{c}14*{c}15",fm=EUR)
row(w,17,'Retainer discount value',formula="-{c}16*{c}10",fm=EUR)
row(w,18,'Mobilisation',formula=f"{S('Mobilisation fee, inspection and survey')}*{{c}}15",fm=EUR)
row(w,19,'Site days',formula=f"MAX(1,ROUNDUP({{c}}27/{S('Productive hours per site day')},0))",fm='0')
row(w,20,'Distance charge',formula=f"MAX(0,{{c}}9-{S('Free radius (km one way)')})*2*{{c}}19*{S('Charge per km beyond free radius')}",fm=EUR)
row(w,21,'Calculated total',formula="{c}16+{c}17+{c}18+{c}20",fm=EUR)
row(w,22,'Minimum',formula=f"MAX({lk('D',I0,I1,'{c}7')}*{{c}}15,{S('Minimum call-out, inspection and survey')}*INDEX(Rates!$E$5:$E$8,MATCH({{c}}6,Rates!$B$5:$B$8,0)))",fm=EUR)
row(w,23,'QUOTE, EUR ex VAT',formula="ROUND(MAX({c}21,{c}22),0)",fm=E0,boldrow=True,fill=ft)
row(w,24,'VAT',formula="{c}23*INDEX(Rates!$D$5:$D$8,MATCH({c}6,Rates!$B$5:$B$8,0))",fm=EUR)
row(w,25,'Total including VAT',formula="{c}23+{c}24",fm=EUR)
sect(w,26,'Cost and margin')
row(w,27,'Field hours',formula=f"{{c}}8*{lk('E',I0,I1,'{c}7')}+1",fm='0.0')
row(w,28,'Report hours',formula=f"{{c}}8*{lk('F',I0,I1,'{c}7')}",fm='0.0')
row(w,29,'Crew cost',formula=f"{{c}}27*{S('Field crew cost per hour, data')}",fm=EUR)
row(w,30,'Equipment cost',formula=f"{{c}}27*{S('Equipment cost per hour, data')}",fm=EUR)
row(w,31,'Processing cost',formula=f"{{c}}28*{S('Processing and report cost per hour')}",fm=EUR)
row(w,32,'Vehicle',formula=f"{{c}}9*2*{{c}}19*{S('Own vehicle cost per km')}",fm=EUR)
row(w,33,'Total direct cost',formula="SUM({c}29:{c}32)",fm=EUR,boldrow=True)
row(w,34,'Gross margin',formula="{c}23-{c}33",fm=EUR)
row(w,35,'Gross margin %',formula="IF({c}23>0,{c}34/{c}23,0)",fm=PCT,boldrow=True)
# ---- Survey
w=sheet('Survey Quote','Change only the yellow column. Prices EUR ex VAT.')
sect(w,5,'Job inputs')
row(w,6,'Region',['Portugal and Iberia','Portugal and Iberia','Western Europe','Portugal and Iberia'])
row(w,7,'Primary deliverable',['Orthomosaic','Stockpile volumes','LiDAR point cloud (needs M400 + L3)','Orthomosaic'])
row(w,8,'Quantity (ha, stockpiles or visits)',[35,6,80,20],fm='#,##0.0')
row(w,9,'Area for add-ons (ha)',[35,0,80,20],fm='#,##0.0')
row(w,10,'Add DSM and DTM',['Yes','No','Yes','No'])
row(w,11,'Add contours',['Yes','No','Yes','No'])
row(w,12,'Ground control set',['Yes','No','Yes','No'])
row(w,13,'Distance one way (km)',[70,25,120,20],fm='0')
row(w,14,'Retainer discount',[0,.08,0,0],fm='0%')
dv(w,f"={RG}",'C6:F6'); dv(w,f"=Rates!$B${U0}:$B${U1}",'C7:F7'); dv(w,'"Yes,No"','C10:F12')
row(w,15,'Unit',formula=lk('G',U0,U1,'{c}7'),font=grn)
sect(w,17,'Price build-up')
row(w,18,'Base rate per unit',formula=lk('C',U0,U1,'{c}7'),fm=EUR,font=grn)
row(w,19,'Region factor',formula="INDEX(Rates!$C$5:$C$8,MATCH({c}6,Rates!$B$5:$B$8,0))",fm='0.00',font=grn)
row(w,20,'Primary deliverable',formula="{c}8*{c}18",fm=EUR)
row(w,21,'DSM and DTM',formula=f'IF({{c}}10="Yes",{{c}}9*Rates!$C${D0},0)',fm=EUR)
row(w,22,'Contours',formula=f'IF({{c}}11="Yes",{{c}}9*Rates!$C${D0+1},0)',fm=EUR)
row(w,23,'Ground control',formula=f'IF({{c}}12="Yes",Rates!$C${D0+2},0)',fm=EUR)
row(w,24,'Service price (with region factor)',formula="SUM({c}20:{c}23)*{c}19",fm=EUR)
row(w,25,'Retainer discount value',formula="-{c}24*{c}14",fm=EUR)
row(w,26,'Mobilisation',formula=f"{S('Mobilisation fee, inspection and survey')}*{{c}}19",fm=EUR)
row(w,27,'Site days',formula=f"MAX(1,ROUNDUP({{c}}36/{S('Productive hours per site day')},0))",fm='0')
row(w,28,'Distance charge',formula=f"MAX(0,{{c}}13-{S('Free radius (km one way)')})*2*{{c}}27*{S('Charge per km beyond free radius')}",fm=EUR)
row(w,29,'Calculated total',formula="{c}24+{c}25+{c}26+{c}28",fm=EUR)
row(w,30,'Minimum',formula=f"MAX({lk('D',U0,U1,'{c}7')}*{{c}}19,{S('Minimum call-out, inspection and survey')}*INDEX(Rates!$E$5:$E$8,MATCH({{c}}6,Rates!$B$5:$B$8,0)))",fm=EUR)
row(w,31,'QUOTE, EUR ex VAT',formula="ROUND(MAX({c}29,{c}30),0)",fm=E0,boldrow=True,fill=ft)
row(w,32,'VAT',formula="{c}31*INDEX(Rates!$D$5:$D$8,MATCH({c}6,Rates!$B$5:$B$8,0))",fm=EUR)
row(w,33,'Total including VAT',formula="{c}31+{c}32",fm=EUR)
sect(w,35,'Cost and margin')
row(w,36,'Field hours',formula=f"{{c}}8*{lk('E',U0,U1,'{c}7')}+1+IF({{c}}12=\"Yes\",2,0)",fm='0.0')
row(w,37,'Processing hours',formula=f"{{c}}8*{lk('F',U0,U1,'{c}7')}+IF({{c}}10=\"Yes\",{{c}}9*0.03,0)+IF({{c}}11=\"Yes\",{{c}}9*0.02,0)",fm='0.0')
row(w,38,'Crew cost',formula=f"{{c}}36*{S('Field crew cost per hour, data')}",fm=EUR)
row(w,39,'Equipment cost',formula=f"{{c}}36*{S('Equipment cost per hour, data')}",fm=EUR)
row(w,40,'Processing cost',formula=f"{{c}}37*{S('Processing and report cost per hour')}",fm=EUR)
row(w,41,'Vehicle',formula=f"{{c}}13*2*{{c}}27*{S('Own vehicle cost per km')}",fm=EUR)
row(w,42,'Total direct cost',formula="SUM({c}38:{c}41)",fm=EUR,boldrow=True)
row(w,43,'Gross margin',formula="{c}31-{c}42",fm=EUR)
row(w,44,'Gross margin %',formula="IF({c}31>0,{c}43/{c}31,0)",fm=PCT,boldrow=True)
wb.save(OUT); print(OUT)
