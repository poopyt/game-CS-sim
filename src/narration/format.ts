/** Numbers as people read them. Shared by the UI and the command-line tools. */

const UNITS = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

/** 1,234 then 12.3K then 4.56M. Rounds down, so it never shows money you do not have. */
export function compact(n: number): string {
  if (n < 0) return '-' + compact(-n);
  if (!Number.isFinite(n)) return 'a lot';
  if (n < 10_000) return Math.floor(n).toString().replace(/\B(?=(\d{3})+$)/, ',');
  const unit = Math.floor(Math.log10(n) / 3);
  if (unit >= UNITS.length) return n.toExponential(2).replace('e+', 'e');
  const scaled = n / Math.pow(1000, unit);
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  const shown = Math.floor(scaled * Math.pow(10, digits)) / Math.pow(10, digits);
  return shown.toFixed(digits) + UNITS[unit];
}

export function money(n: number): string {
  return '$' + compact(n);
}

export function rate(n: number): string {
  return n < 100 ? '$' + n.toFixed(1) : money(n);
}

export function times(mult: number): string {
  return 'x' + (mult < 100 ? mult.toFixed(2) : compact(mult));
}

export function percent(share: number): string {
  return Math.round(share * 100) + '%';
}

/** What a bonus adds: +24%, or −6%. */
export function bonus(mult: number): string {
  const pc = Math.round((mult - 1) * 100);
  return (pc < 0 ? '−' + -pc : pc > 0 ? '+' + compact(pc) : '0') + '%';
}

export function signed(n: number): string {
  return n > 0 ? '+' + n : n < 0 ? '−' + -n : '0';
}

/** 1 player, 2 players. */
export function count(n: number, one: string, many = one + 's'): string {
  return compact(n) + ' ' + (n === 1 ? one : many);
}

const PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function place(index: number): string {
  return PLACES[index] ?? index + 1 + 'th';
}

/** A countdown: 3:07. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? [h, two(m), two(s % 60)].join(':') : [m, two(s % 60)].join(':');
}

/** A length of time: 42 min, 8h 12m, 3d 4h, 2h. */
export function span(seconds: number): string {
  const m = Math.floor(seconds / 60);
  if (m < 60) return m + ' min';
  const h = Math.floor(m / 60);
  const rest = (n: number, unit: string) => (n ? ' ' + n + unit : '');
  if (h < 24) return h + 'h' + rest(m % 60, 'm');
  return Math.floor(h / 24) + 'd' + rest(h % 24, 'h');
}
