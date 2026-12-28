import {
  collection,
  doc,
  getDocFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { toEpochMs } from '@/lib/repositories/converters';

export interface DeviceSessionRecord {
  deviceId: string;
  userId: string;
  deviceName: string;
  platform: string;
  appVersion: string;
  sessionToken: string;
  sessionStatus: 'active' | 'revoked';
  lastActiveAt: number;
  loggedInAt: number;
  revokedAt?: number;
  revokedByDeviceName?: string;
  isCurrent: boolean;
}

const DEVICE_ID_KEY = 'grandsoniq_device_id';
const SESSION_TOKEN_KEY = 'grandsoniq_session_token';
const APP_VERSION = '1.2.0-web';

function randomToken(prefix: string): string {
  const part =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${part}`;
}

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const next = randomToken('web');
    localStorage.setItem(DEVICE_ID_KEY, next);
    return next;
  } catch {
    return randomToken('web');
  }
}

export function getCurrentSessionToken(): string {
  try {
    return localStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function clearLocalSessionToken(): void {
  try {
    localStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage restriction
  }
}

export function getCurrentDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Trình duyệt Web';
  const ua = navigator.userAgent;
  const browser = ua.includes('Edg/')
    ? 'Edge'
    : ua.includes('Chrome/')
      ? 'Chrome'
      : ua.includes('Firefox/')
        ? 'Firefox'
        : ua.includes('Safari/')
          ? 'Safari'
          : 'Web';
  const os = ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Mac OS')
      ? 'macOS'
      : ua.includes('Android')
        ? 'Android'
        : ua.includes('iPhone') || ua.includes('iPad')
          ? 'iOS'
          : ua.includes('Linux')
            ? 'Linux'
            : 'Thiết bị Web';
  return `${browser} · ${os}`;
}

/**
 * Đăng ký / kiểm tra phiên đăng nhập trên `user_devices/{device_id}` (chuẩn 100% snake_case).
 * Khi khởi động lại, kiểm tra `getDocFromServer` trước để không ghi đè phiên đã bị thu hồi (`revoked`).
 */
export async function ensureDeviceSession(
  db: Firestore,
  uid: string,
  forceNewToken = false
): Promise<{ status: 'active' | 'revoked'; token: string }> {
  const deviceId = getOrCreateDeviceId();
  const ref = doc(db, 'user_devices', deviceId);
  let token = getCurrentSessionToken();

  if (!forceNewToken && token) {
    try {
      const serverSnap = await getDocFromServer(ref);
      if (serverSnap.exists()) {
        const raw = serverSnap.data() as Record<string, unknown>;
        if (
          raw.user_id === uid &&
          raw.session_token === token &&
          raw.session_status === 'revoked'
        ) {
          return { status: 'revoked', token };
        }
      }
    } catch {
      // Offline or rules fallback — continue safely
    }
  }

  if (forceNewToken || !token) {
    token = randomToken('sess');
    try {
      localStorage.setItem(SESSION_TOKEN_KEY, token);
    } catch {
      // Ignore storage restriction
    }
  }

  await setDoc(
    ref,
    {
      user_id: uid,
      device_id: deviceId,
      device_name: getCurrentDeviceName(),
      platform: 'web',
      app_version: APP_VERSION,
      session_token: token,
      session_status: 'active',
      logged_in_at: serverTimestamp(),
      last_active_at: serverTimestamp(),
      updated_at: serverTimestamp(),
    },
    { merge: true }
  );

  return { status: 'active', token };
}

export function subscribeUserDevices(
  db: Firestore,
  uid: string,
  onDevices: (devices: DeviceSessionRecord[]) => void,
  onCurrentRevoked: () => void
): Unsubscribe {
  const currentDeviceId = getOrCreateDeviceId();
  const currentToken = getCurrentSessionToken();
  const q = query(collection(db, 'user_devices'), where('user_id', '==', uid));

  return onSnapshot(
    q,
    (snap) => {
      const list: DeviceSessionRecord[] = snap.docs
        .map((d) => {
          const raw = d.data() as Record<string, unknown>;
          const status: 'active' | 'revoked' = raw.session_status === 'revoked' ? 'revoked' : 'active';
          const isCurrent = d.id === currentDeviceId;
          if (isCurrent && currentToken && raw.session_token === currentToken && status === 'revoked') {
            onCurrentRevoked();
          }
          return {
            deviceId: d.id,
            userId: String(raw.user_id ?? ''),
            deviceName: String(raw.device_name ?? (raw.platform === 'android' ? 'GrandSoniq Android' : 'Trình duyệt Web')),
            platform: String(raw.platform ?? 'web'),
            appVersion: String(raw.app_version ?? ''),
            sessionToken: String(raw.session_token ?? ''),
            sessionStatus: status,
            lastActiveAt: toEpochMs(raw.last_active_at ?? raw.updated_at, 0),
            loggedInAt: toEpochMs(raw.logged_in_at ?? raw.updated_at, 0),
            revokedAt: raw.revoked_at ? toEpochMs(raw.revoked_at, 0) : undefined,
            revokedByDeviceName: raw.revoked_by_device_name ? String(raw.revoked_by_device_name) : undefined,
            isCurrent,
          };
        })
        .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.lastActiveAt - a.lastActiveAt);

      onDevices(list);
    },
    () => {
      // Non-fatal fallback
    }
  );
}

export async function revokeDeviceSession(db: Firestore, targetDeviceId: string): Promise<void> {
  const byDeviceId = getOrCreateDeviceId();
  const byDeviceName = getCurrentDeviceName();
  await updateDoc(doc(db, 'user_devices', targetDeviceId), {
    session_status: 'revoked',
    revoked_at: serverTimestamp(),
    revoked_by_device_id: byDeviceId,
    revoked_by_device_name: byDeviceName,
    fcm_token: '',
    updated_at: serverTimestamp(),
  });
}

export async function revokeOtherDeviceSessions(
  db: Firestore,
  devices: DeviceSessionRecord[]
): Promise<number> {
  const byDeviceId = getOrCreateDeviceId();
  const byDeviceName = getCurrentDeviceName();
  const targets = devices.filter((d) => !d.isCurrent && d.sessionStatus === 'active');
  if (!targets.length) return 0;

  const batch = writeBatch(db);
  for (const d of targets) {
    batch.update(doc(db, 'user_devices', d.deviceId), {
      session_status: 'revoked',
      revoked_at: serverTimestamp(),
      revoked_by_device_id: byDeviceId,
      revoked_by_device_name: byDeviceName,
      fcm_token: '',
      updated_at: serverTimestamp(),
    });
  }
  await batch.commit();
  return targets.length;
}
