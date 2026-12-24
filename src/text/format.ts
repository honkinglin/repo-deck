const UNITS = [
  [1e9, 'B'],
  [1e6, 'M'],
  [1e3, 'k'],
] as const;

/** 1234 → 1.2k。向下取整，不夸大数字。 */
export function formatNumber(n: number | null): string {
  if (n === null) return '—';
  for (const [size, suffix] of UNITS) {
    if (n < size) continue;
    const value = n / size;
    return `${value < 10 ? Math.floor(value * 10) / 10 : Math.floor(value)}${suffix}`;
  }
  return String(n);
}

export function formatDate(iso: string | null): string {
  return iso ? new Date(iso).toISOString().slice(0, 10) : '—';
}
