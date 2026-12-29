import type { RoleKey, Track } from '@/lib/types';
import { DAY_MS, formatDate, norm } from '@/lib/format';

export const DAILY_WEIGHTS = [
  42, 55, 47, 62, 69, 57, 43, 59, 55, 75, 68, 62, 81, 67, 51, 63, 49, 64, 66, 84, 76, 100, 81, 92, 86, 101, 93, 112,
];

export function computeTrendData(tracks: Track[], days: 7 | 28 | 90) {
  const now = Date.now();
  const total = tracks.filter((item) => item.status === 'approved').reduce((a, t) => a + t.plays, 0);
  const weights = Array.from(
    { length: days },
    (_, i) => DAILY_WEIGHTS[(i + 28 - (days % 28)) % 28] * (days === 90 ? 0.88 + 0.13 * Math.cos(i * 0.26) : 1)
  );
  const base = DAILY_WEIGHTS.reduce((a, b) => a + b, 0);
  const values = weights.map((w, i) => ({
    date: now - DAY_MS * (days - i - 1),
    value: Math.round((total * w) / base),
  }));
  const growth = days === 7 ? '16,2' : days === 28 ? '24,8' : '32,5';
  return { values, sum: values.reduce((s, v) => s + v.value, 0), growth };
}

export function exportTrendCsv(tracks: Track[], role: RoleKey, days: 7 | 28 | 90) {
  const { values } = computeTrendData(tracks, days);
  const csv = ['Ngày,Lượt nghe', ...values.map((row) => `${formatDate(row.date)},${row.value}`)].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `GrandSoniq-${role}-${days}-ngay.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function isPlayable(t: Track | undefined): t is Track {
  return !!t && t.kind === 'Bài hát' && t.status !== 'removed';
}

export function normalizeGenreSlug(name: string): string {
  return norm(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
