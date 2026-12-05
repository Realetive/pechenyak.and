const ru = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function fmt(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const rounded = Math.round(value * 10 ** digits) / 10 ** digits;
  return ru.format(rounded);
}

export function fmtMoney(value: number, currency = '₽'): string {
  if (!Number.isFinite(value)) return '—';
  return `${fmt(value, 2)} ${currency}`;
}

export function fmtM2(cm2: number): string {
  return `${fmt(cm2 / 10000, 3)} м²`;
}

export function fmtPct(value: number): string {
  return `${fmt(value, 1)}%`;
}

export function plural(n: number, one: string, few: string, many: string): string {
  const abs = Math.abs(n) % 100;
  const last = abs % 10;
  if (abs > 10 && abs < 20) return many;
  if (last === 1) return one;
  if (last >= 2 && last <= 4) return few;
  return many;
}
