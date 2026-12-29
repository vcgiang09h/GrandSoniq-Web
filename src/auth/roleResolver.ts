import { isFirebaseConfigured } from '@/lib/firebase';
import { toEpochMs } from '@/lib/repositories/converters';
import type { RoleKey, UserRecord } from '@/lib/types';

export interface AuthUserDoc extends Partial<UserRecord> {
  display_name?: string;
  displayName?: string;
  avatar_url?: string;
  avatarUrl?: string;
  account_status?: string;
  accountStatus?: string;
  isLocked?: boolean;
  is_locked?: boolean;
  admin_roles?: string[];
  adminRoles?: string[];
  roles?: string[];
  listening_tier?: string;
  listeningTier?: string;
  managed_artist_ids?: string[];
  managedArtistIds?: string[];
  artist_id?: string;
  artistId?: string;
  publisher_id?: string;
  publisherId?: string;
  isPremium?: boolean;
  is_premium?: boolean;
  premiumUntil?: unknown;
  premium_until?: unknown;
  subscriptionEndAt?: unknown;
}

/**
 * Trích xuất danh sách vai trò quản trị từ `admin_roles`, `roles` hoặc `user_roles`.
 */
export function extractAdminRoles(docData: AuthUserDoc | null | undefined, extraRoles: string[] = []): string[] {
  const out = new Set<string>(extraRoles.map((r) => r.toLowerCase()));
  if (docData) {
    for (const src of [docData.admin_roles, docData.adminRoles, docData.roles]) {
      if (Array.isArray(src)) {
        for (const r of src) {
          if (typeof r === 'string' && r.trim()) out.add(r.toLowerCase());
        }
      }
    }
    if (typeof docData.role === 'string' && docData.role !== 'listener') {
      out.add(docData.role.toLowerCase());
    }
  }
  return Array.from(out);
}

/**
 * Ánh xạ document `users/{uid}` (+ `user_roles`) từ Firestore chuẩn sang `RoleKey` của UI.
 * Khớp trực tiếp với `firestore.rules` (ưu tiên `account_status == 'locked'` -> `admin > editor > publisher > artist` -> `listening_tier` / `premium_until`).
 */
export function resolveRoleFromUserDoc(
  docData: AuthUserDoc | null | undefined,
  now: number = Date.now(),
  extraRoles: string[] = []
): RoleKey {
  if (docData) {
    const accStatus = (docData.account_status ?? docData.accountStatus ?? 'active').toLowerCase();
    if (
      accStatus === 'locked' ||
      accStatus === 'suspended' ||
      docData.locked === true ||
      docData.isLocked === true ||
      docData.is_locked === true
    ) {
      return 'locked';
    }
  }

  const roles = extractAdminRoles(docData, extraRoles);
  if (roles.includes('admin')) return 'admin';
  if (roles.includes('editor')) return 'editor';
  if (roles.includes('publisher')) return 'publisher';
  if (roles.includes('artist')) return 'artist';

  if (!docData) return 'free';

  const tier = (docData.listening_tier ?? docData.listeningTier ?? docData.tier ?? 'free').toLowerCase();
  const isPrem = tier === 'premium' || docData.isPremium === true || docData.is_premium === true;
  if (isPrem) {
    const endRaw = docData.premium_until ?? docData.premiumUntil ?? docData.subscriptionEndAt;
    if (endRaw !== undefined && endRaw !== null) {
      const endMs = toEpochMs(endRaw, 0);
      if (endMs > 0 && endMs <= now) {
        return 'expired';
      }
    }
    return 'premium';
  }

  return 'free';
}

export function mapAuthErrorMessage(code?: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không đúng.';
    case 'auth/invalid-email':
      return 'Định dạng email không hợp lệ.';
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký tài khoản.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu (cần ít nhất 6 ký tự).';
    case 'auth/user-disabled':
      return 'Tài khoản này đã bị vô hiệu hóa.';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.';
    case 'auth/network-request-failed':
      return 'Không thể kết nối máy chủ xác thực. Kiểm tra mạng của bạn.';
    case 'auth/operation-not-allowed':
      return 'Phương thức đăng nhập này chưa được bật trong Firebase Console.';
    case 'auth/popup-closed-by-user':
      return 'Bạn đã đóng cửa sổ đăng nhập trước khi hoàn tất.';
    case 'auth/cancelled-popup-request':
      return 'Yêu cầu đăng nhập đã bị hủy. Vui lòng thử lại.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ đăng nhập popup. Hãy cho phép popup cho trang này.';
    case 'auth/account-exists-with-different-credential':
      return 'Email này đã được liên kết với một phương thức đăng nhập khác (Google / Facebook / Email).';
    case 'auth/unauthorized-domain':
      return 'Tên miền hiện tại chưa được thêm vào Authorized Domains trong Firebase Authentication.';
    default:
      return 'Đăng nhập không thành công. Vui lòng thử lại.';
  }
}

export const isStrictFirebaseAuth =
  isFirebaseConfigured && import.meta.env.VITE_ENABLE_FIREBASE_AUTH === 'true';
