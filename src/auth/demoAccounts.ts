import type { RoleKey } from '@/lib/types';

export interface FirestoreDemoAccount {
  uid: string;
  email: string;
  displayName: string;
  roleKey: RoleKey;
  badge: string;
  desc: string;
  artistId?: string;
}

/**
 * Danh sách tài khoản demo khớp trực tiếp với Firebase Auth/Firestore & DemoAccounts.kt bên Android.
 * Có thể ghi đè mật khẩu dùng chung qua biến môi trường `VITE_DEMO_PASSWORD` trong `.env.local`.
 */
export const FIRESTORE_DEMO_PASSWORD: string =
  import.meta.env.VITE_DEMO_PASSWORD || 'GrandSoniq@123';

export const FIRESTORE_DEMO_ACCOUNTS: FirestoreDemoAccount[] = [
  {
    uid: 'demo_free_01',
    email: 'free@grandsoniq.demo',
    displayName: 'Demo Người nghe Free',
    roleKey: 'free',
    badge: 'Gói Free',
    desc: 'Nghe chuẩn 128 kbps, giới hạn skip/ngày',
  },
  {
    uid: 'demo_premium_01',
    email: 'premium@grandsoniq.demo',
    displayName: 'Demo Người nghe Premium',
    roleKey: 'premium',
    badge: 'Gói Premium',
    desc: 'Lossless, tạo phòng nghe chung & AI Playlist',
  },
  {
    uid: 'fvhP6cy9a6Y0BTkMbsY0aQVk22b2',
    email: 'huonghuong1250@gmail.com',
    displayName: 'Sơn Tùng MTP',
    roleKey: 'artist',
    badge: 'Nghệ sĩ',
    artistId: 'art_son_tung_m_tp',
    desc: 'Nghe nhạc bình thường + Studio Nghệ sĩ: sửa hồ sơ, gửi bài hát/album & xem thống kê',
  },
  {
    uid: 'demo_artist_den_01',
    email: 'denvau@grandsoniq.demo',
    displayName: 'Nghệ sĩ Đen Vâu',
    roleKey: 'artist',
    badge: 'Nghệ sĩ',
    artistId: 'art_den',
    desc: 'Tài khoản demo Nghệ sĩ Đen: đã xác thực sẵn, vào thẳng Studio Nghệ sĩ',
  },
  {
    uid: 'demo_artist_premium_01',
    email: 'artist.premium@grandsoniq.demo',
    displayName: 'GrandSoniq',
    roleKey: 'publisher',
    badge: 'Nhà phát hành · Premium',
    desc: 'Quản lý danh mục phát hành & kiểm duyệt nội dung đơn vị',
  },
  {
    uid: 'demo_editor_free_01',
    email: 'editor@grandsoniq.demo',
    displayName: 'Biên tập viên GrandSoniq',
    roleKey: 'editor',
    badge: 'Biên tập viên',
    desc: 'Kiểm duyệt bài hát, album, banner & báo cáo',
  },
  {
    uid: 'demo_admin_01',
    email: 'admin@grandsoniq.demo',
    displayName: 'Quản trị viên GrandSoniq',
    roleKey: 'admin',
    badge: 'Quản trị viên',
    desc: 'Toàn quyền quản trị hệ thống & nhật ký',
  },
  {
    uid: 'demo_expired_01',
    email: 'expired@grandsoniq.demo',
    displayName: 'Demo Premium Hết hạn',
    roleKey: 'expired',
    badge: 'Premium hết hạn',
    desc: 'Đã hết hạn gói Premium, tự hạ về Free',
  },
  {
    uid: 'demo_locked_01',
    email: 'locked@grandsoniq.demo',
    displayName: 'Demo Tài khoản Bị khóa',
    roleKey: 'locked',
    badge: 'Tạm khóa',
    desc: 'Kiểm thử màn hình khóa & chặn quyền ghi',
  },
];
