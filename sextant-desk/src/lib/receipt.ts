import lockup from '../assets/lockup-night.svg?raw';
import { saveFile } from './platform.ts';
import { money } from './money.ts';
import { fmtDay, fmtRange } from './dates.ts';
import type { Booking, Business } from './types.ts';

const METHOD: Record<string, string> = { stripe: 'Card online (Stripe)', pos: 'Card in person', cash: 'Cash', transfer: 'Bank transfer', none: 'Not paid yet' };

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
}

/** Receipt as an A4 page of HTML (used for the PDF and for the on-screen preview). */
export function receiptHtml(b: Booking, biz: Business | null): string {
  const cur = b.currency || 'EUR';
  const lines: [string, number][] = [[`${b.tour_title} · ${b.guests} ${b.guests === 1 ? 'guest' : 'guests'}`, b.total_cents - (b.extras || []).reduce((s, e) => s + e.cents, 0)]];
  for (const e of b.extras || []) lines.push([e.name, e.cents]);
  const bal = Math.max(0, b.total_cents - b.paid_cents);
  const no = b.receipt_no || (b.ref && b.ref !== 'NEW' ? b.ref : 'Pending sync');
  const issued = b.paid_at ? fmtDay(b.paid_at.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' }) : fmtDay(new Date().toISOString().slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' });
  const bizLine = [biz?.name || 'SextantTours', biz?.address, biz?.tax_id ? 'NIF ' + biz.tax_id : ''].filter(Boolean).map(esc).join(' · ');
  const contact = [biz?.phone, biz?.email].filter(Boolean).map(esc).join(' · ');
  const F = `font-family:Manrope,'Noto Sans JP','Noto Sans SC','Microsoft YaHei','Yu Gothic',system-ui,sans-serif`;
  const D = `font-family:Sora,Manrope,system-ui,sans-serif`;
  const tile = (l: string, v: string) => `<div style="background:#F3F5F6;border-radius:14px;padding:14px 16px"><div style="font:600 10.5px/1.3 Manrope,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#535C63">${l}</div><div style="margin-top:6px;${D};font-weight:400;font-size:17px;line-height:1.3;color:#0F1112">${v}</div></div>`;
  return `<div style="width:794px;min-height:1123px;background:#fff;color:#0F1112;${F};box-sizing:border-box;position:relative">
  <div style="background:#0F1112;padding:36px 48px 30px;display:flex;justify-content:space-between;align-items:flex-end">
    <div style="width:260px">${lockup.replace('<svg', '<svg style="width:260px;height:auto;display:block"')}</div>
    <div style="text-align:right"><div style="font:600 11px/1.3 Manrope,sans-serif;letter-spacing:.16em;text-transform:uppercase;color:#8F989E">Receipt</div><div style="${D};font-weight:300;font-size:30px;line-height:1.1;color:#F5F7F8;margin-top:6px">${esc(no)}</div></div>
  </div>
  <div style="padding:34px 48px 0">
    <div style="display:flex;justify-content:space-between;gap:24px;font-size:13px;line-height:1.55;color:#535C63">
      <div><div style="font:600 10.5px/1.3 Manrope,sans-serif;letter-spacing:.14em;text-transform:uppercase;margin-bottom:6px">From</div>${bizLine}<br>${contact}</div>
      <div style="text-align:right"><div style="font:600 10.5px/1.3 Manrope,sans-serif;letter-spacing:.14em;text-transform:uppercase;margin-bottom:6px">Billed to</div><span style="color:#0F1112;font-weight:600">${esc(b.name)}</span><br>${[b.email, b.phone, b.country].filter(Boolean).map(esc).join('<br>')}</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin:28px 0 26px">
      ${tile('Booking', esc(b.ref !== 'NEW' ? b.ref : '—'))}${tile('Date', esc(fmtRange(b.start_date, b.end_date) + ' ' + b.end_date.slice(0, 4)))}${tile('Issued', esc(issued))}
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:14.5px;line-height:1.5">
      <thead><tr><th style="text-align:left;font:600 10.5px/1.3 Manrope,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#535C63;padding:0 0 10px">Description</th><th style="text-align:right;font:600 10.5px/1.3 Manrope,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#535C63;padding:0 0 10px">Amount</th></tr></thead>
      <tbody>${lines.map(([l, c]) => `<tr><td style="padding:12px 0;border-top:1px solid #DDE2E5">${esc(l)}</td><td style="padding:12px 0;border-top:1px solid #DDE2E5;text-align:right;white-space:nowrap">${money(c, cur)}</td></tr>`).join('')}</tbody>
      <tfoot>
        <tr><td style="padding:16px 0 6px;border-top:1.5px solid #0F1112;font-weight:700">Total</td><td style="padding:16px 0 6px;border-top:1.5px solid #0F1112;text-align:right;${D};font-weight:300;font-size:28px">${money(b.total_cents, cur)}</td></tr>
        ${b.paid_cents > 0 ? `<tr><td style="padding:4px 0;color:#1F7A52">Paid · ${esc(METHOD[b.pay_method] || b.pay_method)}</td><td style="padding:4px 0;text-align:right;color:#1F7A52">${money(b.paid_cents, cur)}</td></tr>` : ''}
        ${bal > 0 ? `<tr><td style="padding:4px 0;color:#8A5F00">Balance due</td><td style="padding:4px 0;text-align:right;color:#8A5F00">${money(bal, cur)}</td></tr>` : ''}
      </tfoot>
    </table>
    ${b.pickup ? `<div style="margin-top:26px;font-size:13.5px;color:#535C63"><b style="color:#0F1112">Pickup:</b> ${esc(b.pickup)}</div>` : ''}
  </div>
  <div style="position:absolute;left:48px;right:48px;bottom:40px;border-top:1px solid #DDE2E5;padding-top:16px;font-size:12.5px;line-height:1.55;color:#535C63">
    ${esc(biz?.footer || 'Thank you for travelling with SextantTours.')}<br>Tipping isn't mandatory or expected in Portugal — it's entirely your choice.
  </div>
</div>`;
}

/** Make the receipt PDF and save/share it. Returns where it went. */
export async function saveReceiptPdf(b: Booking, biz: Business | null): Promise<string> {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;z-index:-1';
  host.innerHTML = receiptHtml(b, biz);
  document.body.appendChild(host);
  try {
    await (document as any).fonts?.ready;
    const canvas = await html2canvas(host.firstElementChild as HTMLElement, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: 'a4', compress: true });
    pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
    pdf.setProperties({ title: `Receipt ${b.receipt_no || b.ref}`, author: biz?.name || 'SextantTours' });
    const name = `SextantTours-receipt-${(b.receipt_no || b.ref || 'draft').replace(/[^A-Za-z0-9-]/g, '')}.pdf`;
    return await saveFile(name, pdf.output('blob'), 'application/pdf');
  } finally {
    host.remove();
  }
}
