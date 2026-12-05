/** Clock hour to "HH:MM". Hours past midnight wrap: 24.5 → "00:30". */
export function hm(h: number): string {
  h = ((h % 24) + 24) % 24;
  let H = Math.floor(h),
    M = Math.round((h - H) * 60);
  if (M === 60) {
    H = (H + 1) % 24;
    M = 0;
  }
  return String(H).padStart(2, '0') + ':' + String(M).padStart(2, '0');
}

/** Hours to "7 h 30 min". */
export function dur(h: number): string {
  const m = Math.round(h * 60);
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** yyyy-mm-dd → "Dec 5". */
export function shortDate(iso: string): string {
  const [, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** 1240 → "1,240": a whole number with thousands commas. */
export function n0(n: number): string {
  const r = Math.round(n);
  return (r < 0 ? '−' : '') + group(String(Math.abs(r)));
}

/** 78.4 → "78.4": decimal point. `trim` drops a trailing ".0". */
export function n1(n: number, digits = 1, trim = false): string {
  const [int, dec] = Math.abs(n).toFixed(digits).split('.');
  const body = group(int) + (dec && !(trim && /^0+$/.test(dec)) ? '.' + dec : '');
  return (n < 0 && Number(Math.abs(n).toFixed(digits)) !== 0 ? '−' : '') + body;
}

/** +4, −2, 0 (a real minus sign), with `digits` decimals. */
export function signed(n: number, digits = 0): string {
  const rounded = Number(n.toFixed(digits));
  if (rounded === 0) return digits ? n1(0, digits) : '0';
  return (rounded > 0 ? '+' : '') + (digits ? n1(rounded, digits) : n0(rounded));
}

/** Water: 250 → "250 ml", 1500 → "1.5 L", 2000 → "2 L". */
export function water(ml: number): string {
  return ml < 1000 ? `${n0(ml)} ml` : `${n1(ml / 1000, 1, true)} L`;
}

/** "Kayra Bereket" → "Kayra B."; one word stays as it is. */
export function shortName(name: string): string {
  const parts = name.replace(/·.*$/, '').trim().split(/\s+/).filter(Boolean);
  if (parts.length < 2) return parts[0] ?? name;
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toLocaleUpperCase('en')}.`;
}

/** "Ece · demo" → "Ece". */
export function firstName(name: string): string {
  return name.replace(/·.*$/, '').trim().split(/\s+/)[0] || name;
}
