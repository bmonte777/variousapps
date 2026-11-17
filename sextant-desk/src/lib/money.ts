export function money(cents: number, currency = 'EUR'): string {
  try {
    return new Intl.NumberFormat('en-IE', {
      style: 'currency',
      currency,
      maximumFractionDigits: cents % 100 ? 2 : 0,
      minimumFractionDigits: cents % 100 ? 2 : 0,
    }).format(cents / 100);
  } catch {
    return `€${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
  }
}

/** "1 480,50" / "1480.5" / "€1,480" / "1.480" → cents. Three digits after a lone separator = thousands. */
export function parseMoney(s: string): number {
  let n = String(s).replace(/[^0-9.,-]/g, '');
  if (!n) return 0;
  const hasComma = n.includes(','), hasDot = n.includes('.');
  if (hasComma && hasDot) {
    // the later one is the decimal separator
    if (n.lastIndexOf(',') > n.lastIndexOf('.')) n = n.replace(/\./g, '').replace(',', '.');
    else n = n.replace(/,/g, '');
  } else if (hasComma || hasDot) {
    const sep = hasComma ? ',' : '.';
    const parts = n.split(sep);
    const last = parts[parts.length - 1];
    if (parts.length > 2 || last.length === 3) n = parts.join('');
    else n = parts.join('.');
  }
  const v = parseFloat(n);
  return Number.isFinite(v) ? Math.round(v * 100) : 0;
}
