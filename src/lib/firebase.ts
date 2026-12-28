import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore, type Firestore } from 'firebase/firestore';
import { connectStorageEmulator, getStorage, type FirebaseStorage } from 'firebase/storage';

export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
  storage: FirebaseStorage;
}

export const firebaseConfig: FirebasePublicConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? 'grandsoniq-demo',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
};

/**
 * Kiểm tra xem dự án đã cấu hình đủ bộ 3 khóa tối thiểu (apiKey, authDomain, appId) hay chưa.
 */
export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.appId,
);

export const useFirebaseEmulator = import.meta.env.VITE_USE_FIREBASE_EMULATOR === 'true';

/**
 * Cờ bật tầng dữ liệu Firestore thật ở runtime.
 * Mặc định `false` cho đến khi hoàn tất Firebase Auth (Bước 5) và Security Rules (Bước 6)
 * để tránh ghi/đọc lỗi lên project thật khi ứng dụng vẫn đang chạy chế độ chuyển vai trò demo.
 */
export const isFirestoreStoreEnabled =
  isFirebaseConfigured && import.meta.env.VITE_ENABLE_FIRESTORE === 'true';

export const FIREBASE_RUNTIME_LABEL = isFirestoreStoreEnabled
  ? `Cloud Firestore · ${firebaseConfig.projectId}${useFirebaseEmulator ? ' (Emulator)' : ''}`
  : isFirebaseConfigured
    ? `Demo Local Store · Đã nạp config Firebase (${firebaseConfig.projectId})`
    : 'Demo Local Store · Đồng bộ mô phỏng GrandSoniq Android';

const EMULATOR_FLAG_KEY = '__grandsoniq_firebase_emulators_connected__';

function hasConnectedEmulators(): boolean {
  return Boolean((globalThis as Record<string, unknown>)[EMULATOR_FLAG_KEY]);
}

function markEmulatorsConnected(): void {
  (globalThis as Record<string, unknown>)[EMULATOR_FLAG_KEY] = true;
}

let cachedServices: FirebaseServices | null = null;

/**
 * Khởi tạo Firebase SDK (Auth, Firestore, Storage) dạng singleton, an toàn với HMR của Vite.
 * Trả về `null` nếu chưa cấu hình biến môi trường Firebase.
 */
export function getFirebaseServices(): FirebaseServices | null {
  if (!isFirebaseConfigured) return null;
  if (cachedServices) return cachedServices;

  const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = getFirestore(app);
  const storage = getStorage(app);

  if (useFirebaseEmulator && !hasConnectedEmulators()) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectStorageEmulator(storage, '127.0.0.1', 9199);
    markEmulatorsConnected();
  }

  cachedServices = { app, auth, db, storage };
  return cachedServices;
}
