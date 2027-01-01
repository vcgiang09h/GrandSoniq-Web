import type { AccessSummary, AdminRole, IconName, PageKey, PermResult, RoleKey, TierPlan } from '@/lib/types';

export interface RoleMeta {
  label: string;
  icon: IconName;
  displayName: string;
  avatarIndex: number;
  rawTier: 'guest' | 'free' | 'premium';
  adminRole: AdminRole | null;
  status: 'active' | 'expired' | 'locked';
  email: string;
  desc: string;
}

export const ROLES: Record<RoleKey, RoleMeta> = {
  guest: {
    label: 'Khách',
    icon: 'globe',
    displayName: 'Khách truy cập',
    avatarIndex: 0,
    rawTier: 'guest',
    adminRole: null,
    status: 'active',
    email: '',
    desc: 'Nghe thử 15 giây (hoặc theo cấu hình hệ thống) và khám phá kho nhạc công khai.',
  },
  free: {
    label: 'Người nghe · Free',
    icon: 'headphones',
    displayName: 'Thanh Hà',
    avatarIndex: 0,
    rawTier: 'free',
    adminRole: null,
    status: 'active',
    email: 'thanhha@grandsoniq.vn',
    desc: 'Tài khoản miễn phí: nghe nhạc chuẩn 128 kbps, giới hạn lượt bỏ qua mỗi ngày, tham gia phòng nghe chung.',
  },
  premium: {
    label: 'Người nghe · Premium',
    icon: 'wave',
    displayName: 'Mai Phương',
    avatarIndex: 4,
    rawTier: 'premium',
    adminRole: null,
    status: 'active',
    email: 'maiphuong@grandsoniq.vn',
    desc: 'Gói Premium: chất lượng Lossless, không quảng cáo, tải ngoại tuyến, tạo phòng nghe chung & AI Playlist.',
  },
  artist: {
    label: 'Nghệ sĩ',
    icon: 'mic',
    displayName: 'Sơn Tùng M-TP',
    avatarIndex: 0,
    rawTier: 'free',
    adminRole: 'artist',
    status: 'active',
    email: 'huonghuong1250@gmail.com',
    desc: 'Quản lý hồ sơ nghệ sĩ, đăng tải bài hát/album kèm video Canvas & lời bài hát, gửi yêu cầu chỉnh sửa tới nhà phát hành.',
  },
  publisher: {
    label: 'Nhà phát hành',
    icon: 'box',
    displayName: 'Khánh Duy · Sóng Records',
    avatarIndex: 1,
    rawTier: 'free',
    adminRole: 'publisher',
    status: 'active',
    email: 'songrecords@grandsoniq.vn',
    desc: 'Quản lý danh mục phát hành, gửi kiểm duyệt bài hát/album và phản hồi yêu cầu từ nghệ sĩ.',
  },
  editor: {
    label: 'Biên tập viên',
    icon: 'edit',
    displayName: 'Thảo Linh',
    avatarIndex: 4,
    rawTier: 'free',
    adminRole: 'editor',
    status: 'active',
    email: 'bientap@grandsoniq.vn',
    desc: 'Kiểm duyệt nội dung chờ phát hành, quản lý banner trang chủ, playlist biên tập, bảng xếp hạng và xử lý phản hồi.',
  },
  admin: {
    label: 'Quản trị viên',
    icon: 'shield',
    displayName: 'Minh Anh',
    avatarIndex: 3,
    rawTier: 'free',
    adminRole: 'admin',
    status: 'active',
    email: 'quantri@grandsoniq.vn',
    desc: 'Quản lý tài khoản, vai trò, đơn vị phát hành, thể loại, chính sách gói, giao dịch, phòng nghe chung và nhật ký hoạt động.',
  },
  expired: {
    label: 'Premium hết hạn',
    icon: 'clock',
    displayName: 'Gia Huy',
    avatarIndex: 1,
    rawTier: 'premium',
    adminRole: null,
    status: 'expired',
    email: 'giahuy@grandsoniq.vn',
    desc: 'Gói Premium đã hết hạn nên tài khoản tự động trở về quyền lợi gói Free.',
  },
  locked: {
    label: 'Tài khoản bị khóa',
    icon: 'shield',
    displayName: 'Quang Khải',
    avatarIndex: 2,
    rawTier: 'free',
    adminRole: null,
    status: 'locked',
    email: 'quangkhai@grandsoniq.vn',
    desc: 'Tài khoản đang tạm bị khóa do vi phạm quy định sử dụng.',
  },
};

export const ROLE_KEYS = Object.keys(ROLES) as RoleKey[];

export function isRoleKey(value: string | undefined): value is RoleKey {
  return !!value && Object.prototype.hasOwnProperty.call(ROLES, value);
}

export const PAGES: Record<PageKey, [label: string, icon: IconName]> = {
  home: ['Tổng quan', 'grid'],
  library: ['Thư viện', 'music'],
  review: ['Kiểm duyệt', 'shield'],
  catalog: ['Kho nhạc', 'music'],
  reports: ['Phản hồi & báo cáo', 'report'],
  'artist-reports': ['Yêu cầu sửa', 'edit'],
  users: ['Người dùng', 'people'],
  publishers: ['Nhà phát hành', 'box'],
  artists: ['Nghệ sĩ', 'mic'],
  genres: ['Thể loại', 'queue'],
  tiers: ['Gói & hạn mức', 'controls'],
  orders: ['Giao dịch', 'card'],
  rooms: ['Phòng nghe chung', 'wave'],
  exports: ['Nhật ký dữ liệu', 'download'],
  audit: ['Nhật ký hoạt động', 'clock'],
  curation: ['Trang khám phá', 'edit'],
  banners: ['Banner trang chủ', 'disc'],
  profile: ['Hồ sơ nghệ sĩ', 'mic'],
  releases: ['Bản phát hành', 'disc'],
  company: ['Thông tin đơn vị', 'box'],
  top: ['Bảng xếp hạng', 'chart'],
  'ai-playlist': ['AI Playlist', 'sparkles'],
  friends: ['Bạn bè & Blend', 'people'],
  premium: ['Gói Premium', 'crown'],
  settings: ['Cài đặt', 'controls'],
};

export type NavGroup = { label: string; items: PageKey[] };

export const NAVIGATION: Record<RoleKey, NavGroup[]> = {
  guest: [
    { label: 'Khám phá', items: ['home', 'top'] },
    { label: 'Tài khoản', items: ['premium', 'settings'] },
  ],
  free: [
    { label: 'Nghe nhạc', items: ['home', 'top', 'library', 'ai-playlist', 'friends', 'rooms'] },
    { label: 'Tài khoản', items: ['profile', 'premium', 'settings'] },
  ],
  premium: [
    { label: 'Nghe nhạc', items: ['home', 'top', 'library', 'ai-playlist', 'friends', 'rooms'] },
    { label: 'Tài khoản', items: ['profile', 'premium', 'settings'] },
  ],
  expired: [
    { label: 'Nghe nhạc', items: ['home', 'top', 'library', 'ai-playlist', 'friends', 'rooms'] },
    { label: 'Tài khoản', items: ['profile', 'premium', 'settings'] },
  ],
  locked: [{ label: 'Tài khoản', items: ['home', 'settings'] }],
  artist: [
    { label: 'Studio nghệ sĩ', items: ['home', 'releases', 'artist-reports', 'profile'] },
    { label: 'Tài khoản', items: ['settings'] },
  ],
  publisher: [
    { label: 'Phát hành', items: ['home', 'releases', 'artist-reports', 'company'] },
    { label: 'Tài khoản', items: ['settings'] },
  ],
  editor: [
    { label: 'Nội dung', items: ['home', 'review', 'reports'] },
    { label: 'Biên tập', items: ['curation', 'banners', 'catalog', 'artists'] },
    { label: 'Tài khoản', items: ['settings'] },
  ],
  admin: [
    { label: 'Quản trị', items: ['home', 'users', 'artists', 'publishers', 'genres'] },
    { label: 'Giám sát', items: ['orders', 'rooms', 'exports', 'audit'] },
    { label: 'Hệ thống', items: ['tiers', 'settings'] },
  ],
};

export function allowedPagesForRole(role: RoleKey): PageKey[] {
  const list = NAVIGATION[role].flatMap((g) => g.items);
  if (role === 'locked') {
    return list;
  }
  const extra: PageKey[] = role === 'admin' ? ['top', 'artists'] : ['top'];
  const merged = [...list];
  for (const p of extra) {
    if (!merged.includes(p)) merged.push(p);
  }
  return merged;
}

export function isListenerRole(role: RoleKey): boolean {
  return ['guest', 'free', 'premium', 'expired'].includes(role);
}

export function canModerateRole(role: RoleKey): boolean {
  return role === 'admin' || role === 'editor';
}

export function accessSummary(roleKey: RoleKey): AccessSummary {
  const r = ROLES[roleKey] || ROLES.guest;
  const isLocked = r.status === 'locked';
  const isExpired = r.status === 'expired';
  const isExempt = !!r.adminRole;
  const effectiveTier: 'free' | 'premium' = isLocked
    ? 'free'
    : isExempt
      ? 'premium'
      : isExpired
        ? 'free'
        : r.rawTier === 'premium'
          ? 'premium'
          : 'free';
  const workspaceMode: AccessSummary['workspaceMode'] = isLocked
    ? 'LISTENER'
    : r.adminRole === 'admin'
      ? 'ADMIN'
      : r.adminRole === 'editor'
        ? 'EDITOR'
        : r.adminRole === 'publisher'
          ? 'PUBLISHER'
          : r.adminRole === 'artist'
            ? 'ARTIST'
            : 'LISTENER';

  return {
    roleKey,
    label: r.label,
    displayName: r.displayName,
    email: r.email,
    desc: r.desc,
    rawTier: r.rawTier,
    effectiveTier,
    adminRole: r.adminRole,
    status: r.status,
    isLocked,
    isExpired,
    isExempt,
    workspaceMode,
    isAdminOnly: workspaceMode === 'ADMIN',
    isRestrictedSocial: r.adminRole === 'admin' || r.adminRole === 'editor',
    isRestrictedFriendsLiveJam: r.adminRole === 'artist' || r.adminRole === 'admin' || r.adminRole === 'editor',
    isRestrictedDiscoveryLibrary: !!r.adminRole,
    isStrictGovernance: workspaceMode === 'ADMIN' || workspaceMode === 'PUBLISHER',
  };
}

export const DEFAULT_GUEST_PREVIEW_SECONDS = 15;

export const DEFAULT_PLANS: TierPlan[] = [
  { name: 'Khách', preview: DEFAULT_GUEST_PREVIEW_SECONDS, ai: 0, quality: '128 kbps' },
  { name: 'Free', skip: 6, ai: 2, quality: 'Tiêu chuẩn' },
  { name: 'Premium', ai: 50, quality: 'Lossless' },
];

export function resolveGuestPreviewSeconds(plans?: TierPlan[]): number {
  const raw = plans?.[0]?.preview;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0
    ? Math.max(DEFAULT_GUEST_PREVIEW_SECONDS, Math.round(raw))
    : DEFAULT_GUEST_PREVIEW_SECONDS;
}

export function capPreviewDuration(
  rawDuration: number,
  isGuestLimited: boolean,
  plans?: TierPlan[]
): number {
  const safeRaw = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : 24;
  if (!isGuestLimited) return safeRaw;
  return Math.min(safeRaw, resolveGuestPreviewSeconds(plans));
}

export function clampPreviewSeekSeconds(
  targetSeconds: number,
  isGuestLimited: boolean,
  plans?: TierPlan[]
): { seconds: number; clamped: boolean; limit: number } {
  const limit = resolveGuestPreviewSeconds(plans);
  const safeTarget = Number.isFinite(targetSeconds) ? Math.max(0, targetSeconds) : 0;
  if (!isGuestLimited) {
    return { seconds: safeTarget, clamped: false, limit };
  }
  if (safeTarget >= limit) {
    return { seconds: Math.max(0, limit - 0.1), clamped: true, limit };
  }
  return { seconds: safeTarget, clamped: false, limit };
}

export function checkPerm(perm: string, roleKey: RoleKey, plans?: TierPlan[]): PermResult {
  const s = accessSummary(roleKey);
  if (s.isLocked) {
    return { ok: false, reason: 'ACCOUNT_LOCKED', msg: 'Tài khoản đang bị khóa — bị từ chối mọi thao tác.' };
  }
  const guestPreviewSeconds = resolveGuestPreviewSeconds(plans);
  const freePlan = plans?.[1] ?? DEFAULT_PLANS[1];
  const premPlan = plans?.[2] ?? DEFAULT_PLANS[2];

  switch (perm) {
    case 'BROWSE_CATALOG':
    case 'STREAM_PREVIEW_30S':
    case 'STREAM_PREVIEW':
      return { ok: true, msg: 'Mọi vai trò đang hoạt động đều xem được.' };
    case 'STREAM_FULL_TRACK':
      return s.roleKey === 'guest'
        ? { ok: false, reason: 'PREVIEW_LIMIT_REACHED', msg: `Khách chỉ nghe thử ${guestPreviewSeconds} giây.` }
        : { ok: true, msg: 'Đã đăng nhập.' };
    case 'STREAM_HIGH_QUALITY':
      return s.effectiveTier === 'premium'
        ? { ok: true, msg: 'Đạt chuẩn 320 kbps.' }
        : { ok: false, reason: 'PREMIUM_REQUIRED', msg: 'Yêu cầu Premium (hoặc vai trò miễn Premium).' };
    case 'STREAM_LOSSLESS':
      return s.effectiveTier === 'premium' && (s.isExempt || premPlan.quality === 'Lossless')
        ? { ok: true, msg: 'FLAC Lossless khả dụng.' }
        : { ok: false, reason: 'PREMIUM_REQUIRED', msg: 'Yêu cầu Premium + chính sách Lossless.' };
    case 'PLAY_PREMIUM_SONGS':
    case 'REORDER_QUEUE':
    case 'DOWNLOAD_OFFLINE':
    case 'AD_FREE':
      return s.effectiveTier === 'premium'
        ? { ok: true, msg: s.isExempt ? 'Miễn Premium theo vai trò.' : 'Đang có gói Premium.' }
        : {
            ok: false,
            reason: s.isExpired ? 'PREMIUM_EXPIRED' : 'PREMIUM_REQUIRED',
            msg: s.isExpired ? 'Premium đã hết hạn, tự hạ về Free.' : 'Tính năng dành cho gói Premium.',
          };
    case 'MANAGE_PERSONAL_LIBRARY':
      if (s.roleKey === 'guest') return { ok: false, reason: 'UNAUTHENTICATED_GUEST', msg: 'Đăng nhập để lưu thư viện cá nhân.' };
      if (s.isRestrictedDiscoveryLibrary) return { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Tài khoản phân quyền không có tab Thư viện cá nhân.' };
      return { ok: true, msg: 'Được phép quản lý playlist & yêu thích.' };
    case 'EXPORT_PERSONAL_DATA':
      return s.roleKey === 'guest'
        ? { ok: false, reason: 'UNAUTHENTICATED_GUEST', msg: 'Cần đăng nhập.' }
        : { ok: true, msg: 'Xuất JSON ẩn danh ghi vào nhật ký dữ liệu.' };
    case 'SOCIAL_INTERACT':
      if (s.roleKey === 'guest') return { ok: false, reason: 'UNAUTHENTICATED_GUEST', msg: 'Cần đăng nhập.' };
      if (s.isRestrictedSocial) return { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Editor/Admin không dùng chức năng follow cá nhân.' };
      return { ok: true, msg: 'Được phép theo dõi.' };
    case 'JOIN_LIVE_JAM':
      if (s.roleKey === 'guest') return { ok: false, reason: 'UNAUTHENTICATED_GUEST', msg: 'Cần đăng nhập.' };
      if (s.isAdminOnly) return { ok: true, msg: 'Admin vào giám sát phòng ẩn danh (không hiện thành viên).' };
      if (s.isRestrictedFriendsLiveJam) return { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Artist/Editor không dùng Live Jam cá nhân.' };
      return { ok: true, msg: 'Được tham gia phòng Live Jam.' };
    case 'CREATE_LIVE_JAM':
      if (s.isRestrictedFriendsLiveJam) return { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Artist/Editor/Admin không dùng Live Jam cá nhân.' };
      return s.effectiveTier === 'premium'
        ? { ok: true, msg: 'Được tạo phòng Live Jam.' }
        : { ok: false, reason: 'PREMIUM_REQUIRED', msg: 'Tạo phòng Live Jam yêu cầu Premium.' };
    case 'GENERATE_AI_PLAYLIST':
      if (s.roleKey === 'guest') return { ok: false, reason: 'UNAUTHENTICATED_GUEST', msg: 'Cần đăng nhập.' };
      if (s.isRestrictedDiscoveryLibrary) return { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Tài khoản phân quyền không dùng AI Playlist.' };
      if (s.effectiveTier === 'free' && (freePlan.ai || 0) <= 0) {
        return { ok: false, reason: 'DAILY_QUOTA_EXCEEDED', msg: 'Gói Free hiện có 0 lượt/ngày.' };
      }
      return { ok: true, msg: `Hạn mức: ${s.effectiveTier === 'premium' ? premPlan.ai : freePlan.ai} lượt/ngày.` };
    case 'USE_BLEND':
      if (s.roleKey === 'guest') return { ok: false, reason: 'UNAUTHENTICATED_GUEST', msg: 'Đăng nhập để tạo Taste Blend.' };
      if (s.isRestrictedFriendsLiveJam) return { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Artist/Editor/Admin không dùng Blend cá nhân.' };
      return { ok: true, msg: 'Được phép phối gu âm nhạc với bạn bè.' };
    case 'MANAGE_OWN_ARTIST_PROFILE':
    case 'SUBMIT_ARTIST_CONTENT':
    case 'VIEW_OWN_ARTIST_ANALYTICS':
      return s.adminRole === 'artist' ? { ok: true, msg: 'Chủ sở hữu hồ sơ nghệ sĩ.' } : { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Chỉ dành cho vai trò Artist.' };
    case 'MANAGE_OWN_PUBLISHER_PROFILE':
    case 'SUBMIT_PUBLISHER_CONTENT':
    case 'MANAGE_PUBLISHER_CONTENT':
      return s.adminRole === 'publisher' ? { ok: true, msg: 'Đại diện nhà phát hành.' } : { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Chỉ dành cho vai trò Publisher.' };
    case 'REVIEW_SUBMISSIONS':
    case 'MANAGE_EDITORIAL_PLAYLISTS':
    case 'MANAGE_HOME_BANNERS':
    case 'HANDLE_FEEDBACK_REPORTS':
      return s.adminRole === 'editor' || s.adminRole === 'admin'
        ? { ok: true, msg: 'Quyền biên tập viên / quản trị.' }
        : { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Chỉ dành cho Editor / Admin.' };
    default:
      return s.adminRole === 'admin' ? { ok: true, msg: 'Quyền riêng của Admin.' } : { ok: false, reason: 'INSUFFICIENT_ROLE', msg: 'Chỉ dành cho vai trò Admin.' };
  }
}
