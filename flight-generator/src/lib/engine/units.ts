// Display units (aviation standard, as Bruno asked):
// mass kg · runway m · distance nm · speed kt / Mach · cruise altitude ft.

export const FT_TO_M = 0.3048;
export const LB_TO_KG = 0.45359237;
export const MACH_KT = 661.5; // knots per Mach (approximate, display only)

const n0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
export const int = (v: number) => n0.format(Math.round(v));

export const nm = (v: number) => `${int(v)} nm`;
export const m = (ft: number) => `${int(ft * FT_TO_M)} m`;
export const kg = (lb: number) => `${int(lb * LB_TO_KG)} kg`;
export const kgh = (pph: number) => `${int(pph * LB_TO_KG)} kg/h`;
export const kt = (v: number) => `${int(v)} kt`;
export const mach = (ktv: number) => `M${(ktv / MACH_KT).toFixed(2)}`;
/** Knots, plus Mach for jets. */
export const speed = (ktv: number) => (ktv > 350 ? `${kt(ktv)} · ${mach(ktv)}` : kt(ktv));
export const hm = (hours: number) => {
  let h = Math.floor(hours);
  let mm = Math.round((hours - h) * 60);
  if (mm === 60) {
    h += 1;
    mm = 0;
  }
  return `${h}h ${String(mm).padStart(2, '0')}m`;
};
export const hmMin = (mins: number) => `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
