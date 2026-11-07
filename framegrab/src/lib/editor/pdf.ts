// A one-page PDF holding a single JPEG, sized so the page is exactly the picture
// (1 pixel = 0.75 pt, i.e. 96 dpi). Small enough that no PDF library is needed.

export function jpegToPdf(jpeg: Uint8Array, widthPx: number, heightPx: number, title = 'Framegrab'): Uint8Array {
  const enc = new TextEncoder();
  const w = +(widthPx * 0.75).toFixed(2);
  const h = +(heightPx * 0.75).toFixed(2);
  const content = enc.encode(`q\n${w} 0 0 ${h} 0 0 cm\n/Im0 Do\nQ\n`);
  const safeTitle = title.replace(/[()\\]/g, '');

  const parts: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array) => {
    parts.push(b);
    length += b.length;
  };
  const obj = (n: number, head: string, stream?: Uint8Array) => {
    offsets[n] = length;
    push(enc.encode(`${n} 0 obj\n${head}\n`));
    if (stream) {
      push(enc.encode('stream\n'));
      push(stream);
      push(enc.encode('\nendstream\n'));
    }
    push(enc.encode('endobj\n'));
  };

  push(enc.encode('%PDF-1.4\n%âãÏÓ\n'));
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4, `<< /Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`, jpeg);
  obj(5, `<< /Length ${content.length} >>`, content);
  obj(6, `<< /Title (${safeTitle}) /Producer (Framegrab) >>`);

  const xref = length;
  let table = `xref\n0 7\n0000000000 65535 f \n`;
  for (let i = 1; i <= 6; i++) table += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  push(enc.encode(`${table}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`));

  const out = new Uint8Array(length);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
