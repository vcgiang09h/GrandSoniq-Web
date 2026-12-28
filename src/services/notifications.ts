import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { toEpochMs } from '@/lib/repositories/converters';

export type NotificationType =
  | 'account'
  | 'security'
  | 'new_song'
  | 'new_album'
  | 'premium'
  | 'social'
  | 'system';

export interface UserNotification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: number;
  targetType?: string;
  targetId?: string;
}

export const NOTIFICATION_TYPE_LABELS: Record<NotificationType, string> = {
  account: 'Tài khoản',
  security: 'Bảo mật',
  new_song: 'Bài hát mới',
  new_album: 'Album mới',
  premium: 'Premium',
  social: 'Cộng đồng',
  system: 'Hệ thống',
};

function normalizeType(value: unknown): NotificationType {
  const s = typeof value === 'string' ? value.toLowerCase() : 'system';
  if (
    s === 'account' ||
    s === 'security' ||
    s === 'new_song' ||
    s === 'new_album' ||
    s === 'premium' ||
    s === 'social'
  ) {
    return s;
  }
  return 'system';
}

export function subscribeUserNotifications(
  db: Firestore,
  uid: string,
  onChange: (items: UserNotification[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'user_notifications'), where('user_id', '==', uid));
  return onSnapshot(
    q,
    (snap) => {
      const items: UserNotification[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          return {
            id: d.id,
            userId: String(raw.user_id ?? uid),
            type: normalizeType(raw.type),
            title: String(raw.title ?? 'Thông báo'),
            body: String(raw.body ?? raw.message ?? raw.content ?? ''),
            isRead: Boolean(raw.is_read ?? false),
            createdAt: toEpochMs(raw.created_at ?? raw.updated_at, 0),
            targetType: raw.target_type ? String(raw.target_type) : undefined,
            targetId: raw.target_id ? String(raw.target_id) : undefined,
          };
        })
        .sort((a, b) => b.createdAt - a.createdAt);
      onChange(items);
    },
    (err) => {
      onError?.(err);
    }
  );
}

/**
 * Tuân thủ firestore.rules: user chỉ được cập nhật `is_read` và `read_at`.
 */
export async function markNotificationRead(db: Firestore, notificationId: string): Promise<void> {
  await updateDoc(doc(db, 'user_notifications', notificationId), {
    is_read: true,
    read_at: serverTimestamp(),
  });
}

export async function markAllNotificationsRead(
  db: Firestore,
  items: UserNotification[]
): Promise<number> {
  const unread = items.filter((n) => !n.isRead);
  if (!unread.length) return 0;
  const batch = writeBatch(db);
  for (const item of unread) {
    batch.update(doc(db, 'user_notifications', item.id), {
      is_read: true,
      read_at: serverTimestamp(),
    });
  }
  await batch.commit();
  return unread.length;
}

export async function deleteNotification(db: Firestore, notificationId: string): Promise<void> {
  await deleteDoc(doc(db, 'user_notifications', notificationId));
}
