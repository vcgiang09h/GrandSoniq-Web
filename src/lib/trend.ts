import type { ArtistReport, OrderRecord, ReportRecord, RoleKey, Track, UserRecord } from '@/lib/types';
import { DAY_MS, formatDate, norm } from '@/lib/format';

export const DAILY_WEIGHTS = [
  42, 55, 47, 62, 69, 57, 43, 59, 55, 75, 68, 62, 81, 67, 51, 63, 49, 64, 66, 84, 76, 100, 81, 92, 86, 101, 93, 112,
];

function csvCell(value: unknown): string {
  const s = String(value ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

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

export function exportOverviewReportCsv(params: {
  tracks: Track[];
  reports: ReportRecord[];
  artistReports: ArtistReport[];
  orders: OrderRecord[];
  users: UserRecord[];
  role: RoleKey;
  days: 7 | 28 | 90;
}) {
  const { tracks, reports, artistReports, orders, users, role, days } = params;
  const approvedSongs = tracks.filter((t) => t.kind === 'Bài hát' && t.status === 'approved');
  const pendingCount = tracks.filter((t) => t.status === 'pending').length;
  const totalPlays = approvedSongs.reduce((s, t) => s + t.plays, 0);
  const openReports = reports.filter((r) => r.status === 'open').length;
  const resolvedReports = reports.filter((r) => r.status === 'resolved').length;
  const openArtistReports = artistReports.filter((r) => r.status === 'open').length;
  const lockedUsers = users.filter((u) => u.locked).length;
  const revenue = orders
    .filter((o) => o.status === 'paid' || o.status === 'Thành công')
    .reduce((s, o) => s + o.amount, 0);
  const topSongs = [...approvedSongs].sort((a, b) => b.plays - a.plays).slice(0, 20);
  const { values } = computeTrendData(tracks, days);

  const lines: string[] = [
    'BÁO CÁO TỔNG QUAN GRANDSONIQ',
    `Vai trò,${csvCell(role)}`,
    `Khoảng thời gian,${days} ngày`,
    `Ngày xuất,${csvCell(formatDate(Date.now()))}`,
    '',
    'CHỈ SỐ TỔNG QUAN,GIÁ TRỊ',
    `Tổng tài khoản,${users.length}`,
    `Tài khoản bị khóa,${lockedUsers}`,
    `Bài hát đã duyệt,${approvedSongs.length}`,
    `Tác phẩm chờ kiểm duyệt,${pendingCount}`,
    `Tổng lượt nghe,${totalPlays}`,
    `Báo cáo chờ xử lý,${openReports}`,
    `Báo cáo đã xử lý,${resolvedReports}`,
    `Yêu cầu chỉnh sửa nghệ sĩ (mở),${openArtistReports}`,
    `Doanh thu thành công (VNĐ),${revenue}`,
    '',
    'TOP BÀI HÁT THEO LƯỢT NGHE THỰC',
    'Hạng,Tên bài hát,Thể loại,Lượt nghe,Trạng thái',
    ...topSongs.map((t, i) =>
      [i + 1, csvCell(t.name), csvCell(t.genre), t.plays, csvCell(t.status)].join(',')
    ),
    '',
    'XU HƯỚNG LƯỢT NGHE THEO NGÀY',
    'Ngày,Lượt nghe',
    ...values.map((row) => `${csvCell(formatDate(row.date))},${row.value}`),
  ];

  const url = URL.createObjectURL(new Blob(['\ufeff', lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `GrandSoniq-BaoCao-${role}-${days}ngay.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function isPlayable(t: Track | undefined): t is Track {
  return !!t && t.kind === 'Bài hát' && t.status !== 'removed';
}

export function normalizeGenreSlug(name: string): string {
  return norm(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}
