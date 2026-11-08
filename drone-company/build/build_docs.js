#!/usr/bin/env node
// Usage: node build_docs.js <input.md> <basename> "<title>" "<subtitle>"
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const {marked}=require('marked'); const {chromium}=require('playwright'); const D=require('docx');
const ROOT=path.resolve(__dirname,'..'); const B=JSON.parse(fs.readFileSync(ROOT+'/brand/brand.json')); const C=B.colors;
const [,,input,base,title,subtitle]=process.argv; const md=fs.readFileSync(input,'utf8'); const toks=marked.lexer(md);
const OUTDIR=ROOT+'/deliverables/'+(base.includes('WordPress')?'wordpress':base.includes('Manual')?'manual':'guide'); fs.mkdirSync(OUTDIR,{recursive:true});
const stamp='November 2026';
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
const WIDE=t=>t.header.length>=7;
const b64=f=>fs.readFileSync(f).toString('base64');
const font=(n,f,w)=>`@font-face{font-family:${n};src:url(data:font/woff2;base64,${b64(ROOT+'/brand/fonts/'+f)}) format('woff2');font-weight:${w};}`;
const css=`${font('Geist','geist-latin-wght-normal.woff2','100 900')}${font('Geist','geist-latin-ext-wght-normal.woff2','100 900')}${font('GeistMono','geist-mono-latin-wght-normal.woff2','100 900')}
@page{size:A4;margin:20mm 18mm 18mm}@page wide{size:A4 landscape;margin:16mm 14mm}@page cover{size:A4;margin:0}
*{box-sizing:border-box}html,body{margin:0;padding:0}body{font:10pt/1.5 Geist,Arial,sans-serif;color:${C.ink}}
.cover{page:cover;width:210mm;height:297mm;background:${C.graphite};color:#fff;padding:26mm 22mm;position:relative;break-after:page}
.cover img{width:92mm}.cover .bar{height:3mm;width:166mm;background:linear-gradient(90deg,${C.thermal_low},${C.thermal_mid} 60%,${C.thermal_high});position:absolute;left:22mm;bottom:58mm}
.cover h1{font-size:42pt;line-height:1.04;letter-spacing:-.03em;font-weight:600;margin:0;position:absolute;left:22mm;right:22mm;bottom:94mm}.cover p{position:absolute;left:22mm;bottom:68mm;margin:0;color:#b9c0cc;font-size:13pt}
.cover .meta{position:absolute;left:22mm;bottom:40mm;font:9pt GeistMono;color:#8b93a1;letter-spacing:.04em}
.toc{break-after:page}.toc h2{font-size:24pt;font-weight:600;letter-spacing:-.02em;margin:0 0 8mm}.toc a{display:flex;justify-content:space-between;color:${C.ink};text-decoration:none;padding:2.2mm 0;border-bottom:.3pt solid #d9dce2;font-size:10.5pt}.toc a span:last-child{font:9pt GeistMono;color:${C.muted}}
h1{font-size:25pt;line-height:1.1;letter-spacing:-.025em;font-weight:600;margin:0 0 7mm;break-before:page;padding-top:3mm;border-top:1.2mm solid transparent;border-image:linear-gradient(90deg,${C.thermal_low},${C.thermal_mid} 60%,${C.thermal_high}) 1}
h2{font-size:14.5pt;font-weight:600;letter-spacing:-.015em;margin:7mm 0 2.5mm;break-after:avoid}h3{font-size:11.5pt;font-weight:600;margin:5mm 0 2mm;break-after:avoid}h4{font-size:10pt;font-weight:600;margin:4mm 0 1mm;break-after:avoid}
p{margin:0 0 2.6mm}ul,ol{margin:0 0 3mm;padding-left:5mm}li{margin-bottom:1mm}a{color:${C.thermal_low}}strong{font-weight:600}code{font:9pt GeistMono}td:empty{height:8mm}pre{font:9pt GeistMono;background:#eef0f4;padding:3mm;border-radius:1.5mm;white-space:pre-wrap}
table{width:100%;border-collapse:collapse;margin:2mm 0 5mm;font-size:8.3pt;line-height:1.35}thead{display:table-header-group}tr{break-inside:avoid}
th{background:${C.graphite};color:#fff;text-align:left;padding:1.6mm 2mm;font-weight:600}td{padding:1.5mm 2mm;border-bottom:.3pt solid #d9dce2;vertical-align:top}
.kv td:first-child{width:32%;font-weight:600;color:${C.muted}}.kv{font-size:9pt}.widewrap{page:wide}.widewrap table{font-size:7.4pt}.widewrap td,.widewrap th{padding:1.1mm 1.4mm}
.check{display:inline-block;width:3mm;height:3mm;border:.4pt solid ${C.ink};margin-right:1.5mm}.fill{background:#FFF3B0;padding:0 .8mm}
`;
const fillHl=s=>s.replace(/\[FILL:[^\]]*\]/g,m=>`<span class="fill">${m}</span>`);
function html(tokenList,pages){let body='',h1s=[];let id=0;
 const lead=new Set();tokenList.forEach((t,i)=>{if(t.type==='table'&&WIDE(t)){let j=i-1,n=0;while(j>=0&&n<6&&(tokenList[j].type==='space'||tokenList[j].type==='paragraph'||(tokenList[j].type==='heading'&&tokenList[j].depth>=2))){if(tokenList[j].type!=='space'){lead.add(tokenList[j]);n++}j--}}});
 let leadBuf='';const add=(h,t)=>{if(lead.has(t))leadBuf+=h;else body+=h};
 for(const t of tokenList){
  if(t.type==='heading'){if(t.depth===1){const a='c'+(++id);h1s.push({a,text:t.text});body+=`<h1 id="${a}">${esc(t.text)}</h1>`}else add(`<h${t.depth}>${fillHl(marked.parseInline(t.text))}</h${t.depth}>`,t)}
  else if(t.type==='table'){const kv=t.header.every(h=>!h.text.trim());const th=kv?'':`<thead><tr>${t.header.map(h=>`<th>${fillHl(marked.parseInline(h.text))}</th>`).join('')}</tr></thead>`;const tb=t.rows.map(r=>`<tr>${r.map(c=>`<td>${fillHl(marked.parseInline(c.text))}</td>`).join('')}</tr>`).join('');const tag=`<table class="${kv?'kv':''}">${th}<tbody>${tb}</tbody></table>`;if(WIDE(t)){body+=`<div class="widewrap">${leadBuf}${tag}</div>`;leadBuf=''}else body+=tag}
  else if(t.type!=='space'){add(fillHl(marked.parser([t])),t)}
 }
 const toc=`<div class="toc"><h2>Contents</h2>${h1s.map((h,i)=>`<a href="#${h.a}"><span>${esc(h.text)}</span><span>${pages?pages[i]:''}</span></a>`).join('')}</div>`;
 const logo=`data:image/svg+xml;base64,${b64(ROOT+'/deliverables/brand/logo/svg/vectrotor-primary-on-dark.svg')}`;
 return {doc:`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${css}</style></head><body><div class="cover"><img src="${logo}"><h1>${esc(title)}</h1><p>${esc(subtitle)}</p><div class="bar"></div><div class="meta">${esc(stamp)}</div></div>${toc}${body}</body></html>`,h1s}}
async function pdf(){const br=await chromium.launch();const pg=await br.newPage();
 const opts=()=>({path:OUTDIR+'/'+base+'.pdf',format:'A4',printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:'<span></span>',footerTemplate:`<div style="font:7.5px Arial;width:100%;padding:0 18mm;display:flex;justify-content:space-between;color:#8b93a1"><span>${B.name} · ${esc(title)}</span><span class="pageNumber"></span></div>`});
 let {doc,h1s}=html(toks);await pg.setContent(doc,{waitUntil:'load'});await pg.waitForTimeout(600);await pg.pdf(opts());
 const out=execFileSync('python3',['-c',`import sys,json,pypdf
r=pypdf.PdfReader(sys.argv[1]);h=json.loads(sys.argv[2]);out=[]
pages=[(p.extract_text() or '') for p in r.pages]
start=2
for t in h:
    f=None
    for i in range(start,len(pages)):
        if ''.join(t.split()) in ''.join(pages[i].split())[:260]:
            f=i+1;start=i;break
    out.append(f or 0)
print(json.dumps(out))`,OUTDIR+'/'+base+'.pdf',JSON.stringify(h1s.map(h=>h.text))]).toString();
 const pages=JSON.parse(out);({doc}=html(toks,pages));await pg.setContent(doc,{waitUntil:'load'});await pg.waitForTimeout(600);await pg.pdf(opts());await br.close();console.log('pdf ok pages for chapters',pages.join(','))}
// DOCX
const FN='Arial';let bm=0;
function runs(text,base={}){const ins=marked.Lexer.lexInline(text);const out=[];const walk=(arr,st)=>{for(const k of arr){if(k.type==='text'||k.type==='escape'){if(k.tokens&&k.tokens.length)walk(k.tokens,st);else out.push(...plain(decode(k.text),st))}else if(k.type==='strong')walk(k.tokens,{...st,bold:true});else if(k.type==='em')walk(k.tokens,{...st,italics:true});else if(k.type==='codespan')out.push(new D.TextRun({text:decode(k.text),font:'Courier New',...st}));else if(k.type==='link'){out.push(new D.ExternalHyperlink({link:k.href,children:[new D.TextRun({text:k.text,style:'Hyperlink',font:FN,...st})]}))}else if(k.type==='br')out.push(new D.TextRun({break:1}));else if(k.raw)out.push(new D.TextRun({text:decode(k.raw),font:FN,...st}))}};walk(ins,base);return out}
const decode=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
function plain(t,st){const parts=t.split(/(\[FILL:[^\]]*\])/);return parts.filter(Boolean).map(p=>new D.TextRun({text:p,font:FN,...st,...(p.startsWith('[FILL:')?{highlight:'yellow'}:{})}))}
function dtable(t,totalW,fontSz){const kv=t.header.every(h=>!h.text.trim());const n=t.header.length;const rows=[t.header.map(h=>h.text),...t.rows.map(r=>r.map(c=>c.text))];
 const L=Array.from({length:n},(_,i)=>Math.max(4,...rows.map(r=>Math.sqrt((r[i]||'').length+1))));const s=L.reduce((a,b)=>a+b,0);let W=L.map(x=>Math.max(Math.round(totalW*0.07),Math.round(totalW*x/s)));const d=totalW-W.reduce((a,b)=>a+b,0);W[W.indexOf(Math.max(...W))]+=d;
 const b={style:D.BorderStyle.SINGLE,size:2,color:'D9DCE2'};const borders={top:b,bottom:b,left:b,right:b};const mar={top:50,bottom:50,left:70,right:70};
 const mk=(txt,w,o={})=>new D.TableCell({width:{size:w,type:D.WidthType.DXA},borders,margins:mar,shading:o.fill?{type:D.ShadingType.CLEAR,fill:o.fill,color:'auto'}:undefined,children:[new D.Paragraph({spacing:{before:0,after:0},children:runs(txt||'',{size:fontSz,color:o.color,bold:o.bold})})]});
 const tr=[];if(!kv)tr.push(new D.TableRow({tableHeader:true,children:t.header.map((h,i)=>mk(h.text,W[i],{fill:C.graphite.slice(1),color:'FFFFFF',bold:true}))}));
 for(const r of t.rows)tr.push(new D.TableRow({cantSplit:true,height:r.some(c=>!c.text.trim())?{value:440,rule:D.HeightRule.ATLEAST}:undefined,children:r.map((c,i)=>mk(c.text,W[i],kv&&i===0?{bold:true,color:'6B7380'}:{}))}));
 return new D.Table({width:{size:totalW,type:D.WidthType.DXA},columnWidths:W,rows:tr})}
function buildDocx(){const P=11906-2*1134,Lw=16838-2*907;const secs=[];let cur=[];const hdrs=[];
 const page=(land)=>({size:land?{width:11906,height:16838,orientation:D.PageOrientation.LANDSCAPE}:{width:11906,height:16838},margin:land?{top:907,bottom:907,left:907,right:907}:{top:1134,bottom:1134,left:1134,right:1134}});
 const header=new D.Header({children:[new D.Paragraph({alignment:D.AlignmentType.RIGHT,children:[new D.TextRun({text:`${B.name} · ${title}`,font:FN,size:16,color:'6B7380'})]})]});
 const footer=new D.Footer({children:[new D.Paragraph({alignment:D.AlignmentType.RIGHT,children:[new D.TextRun({children:[D.PageNumber.CURRENT],font:FN,size:16,color:'6B7380'})]})]});
 const flush=(land)=>{if(cur.length){secs.push({properties:{page:page(land),type:D.SectionType.NEXT_PAGE},headers:{default:header},footers:{default:footer},children:cur});cur=[]}};
 const h=[D.HeadingLevel.HEADING_1,D.HeadingLevel.HEADING_2,D.HeadingLevel.HEADING_3,D.HeadingLevel.HEADING_4];
 const body=[];let chap=[];let leadN=0;
 for(const t of toks){if(t.type==='space')continue;const isLead=(t.type==='paragraph'||(t.type==='heading'&&t.depth>=2));if(t.type==='heading'&&t.depth===1){const id='ch'+(++bm);chap.push({id,text:t.text});if(cur.length){cur.push(new D.Paragraph({children:[new D.PageBreak()]}))}cur.push(new D.Paragraph({heading:h[0],children:[new D.Bookmark({id,children:[new D.TextRun({text:decode(t.text),font:FN})]})]}))}
  else if(t.type==='heading')cur.push(new D.Paragraph({heading:h[t.depth-1],children:runs(t.text,{})}));
  else if(t.type==='paragraph')cur.push(new D.Paragraph({spacing:{after:110,line:276},children:runs(t.text,{size:20})}));
  else if(t.type==='list'){for(const it of t.items){const txt=it.tokens.filter(x=>x.type==='text').map(x=>x.text).join(' ');cur.push(new D.Paragraph({numbering:{reference:t.ordered?'num':'bul',level:0,instance:t.ordered?(bm*100+Math.round(t.start||1)):0},spacing:{after:50},children:runs(txt,{size:20})}))}}
  else if(t.type==='table'){if(WIDE(t)){const lead=cur.splice(cur.length-Math.min(leadN,6),Math.min(leadN,6));flush(false);cur.push(...lead);cur.push(dtable(t,Lw,14));flush(true)}else{cur.push(dtable(t,P,16));cur.push(new D.Paragraph({spacing:{after:120},children:[]}))}}
  else if(t.type==='code'){cur.push(new D.Paragraph({spacing:{after:120},shading:{type:D.ShadingType.CLEAR,fill:'EEF0F4',color:'auto'},children:[new D.TextRun({text:t.text,font:'Courier New',size:18})]}))}
  else if(t.type==='blockquote'){cur.push(new D.Paragraph({indent:{left:300},spacing:{after:110},children:runs(t.text,{size:20,italics:true})}))}
  leadN=isLead?leadN+1:0}
 flush(false);
 const logo=fs.readFileSync(ROOT+'/deliverables/brand/logo/png/vectrotor-primary-on-light.png');const dim=(()=>{const b=logo;return{w:b.readUInt32BE(16),h:b.readUInt32BE(20)}})();
 const front=[new D.Paragraph({spacing:{before:1800,after:600},children:[new D.ImageRun({type:'png',data:logo,transformation:{width:300,height:Math.round(300*dim.h/dim.w)}})]}),new D.Paragraph({spacing:{before:2400,after:200},children:[new D.TextRun({text:title,font:FN,size:64,bold:true})]}),new D.Paragraph({spacing:{after:200},children:[new D.TextRun({text:subtitle,font:FN,size:26,color:'6B7380'})]}),new D.Paragraph({children:[new D.TextRun({text:stamp,font:FN,size:20,color:'6B7380'})]}),new D.Paragraph({children:[new D.PageBreak()]}),new D.Paragraph({heading:D.HeadingLevel.HEADING_1,children:[new D.TextRun({text:'Contents',font:FN})]}),...chap.map(c=>new D.Paragraph({spacing:{after:80},children:[new D.InternalHyperlink({anchor:c.id,children:[new D.TextRun({text:decode(c.text),font:FN,size:21,color:C.thermal_low.slice(1)})]})]}))];
 secs.unshift({properties:{page:page(false)},children:front});
 const doc=new D.Document({creator:B.name,title,styles:{default:{document:{run:{font:FN,size:20}},heading1:{run:{font:FN,size:40,bold:true,color:C.ink.slice(1)},paragraph:{spacing:{before:0,after:200},keepNext:true}},heading2:{run:{font:FN,size:28,bold:true,color:C.ink.slice(1)},paragraph:{spacing:{before:280,after:100},keepNext:true}},heading3:{run:{font:FN,size:23,bold:true},paragraph:{spacing:{before:200,after:80},keepNext:true}},heading4:{run:{font:FN,size:20,bold:true},paragraph:{spacing:{before:160,after:60},keepNext:true}}}},numbering:{config:[{reference:'bul',levels:[{level:0,format:D.LevelFormat.BULLET,text:'•',alignment:D.AlignmentType.LEFT,style:{paragraph:{indent:{left:360,hanging:220}}}}]},{reference:'num',levels:[{level:0,format:D.LevelFormat.DECIMAL,text:'%1.',alignment:D.AlignmentType.LEFT,style:{paragraph:{indent:{left:360,hanging:260}}}}]}]},sections:secs});
 return D.Packer.toBuffer(doc).then(b=>{fs.writeFileSync(OUTDIR+'/'+base+'.docx',b);console.log('docx ok')})}
(async()=>{await pdf();await buildDocx()})().catch(e=>{console.error(e);process.exit(1)});
