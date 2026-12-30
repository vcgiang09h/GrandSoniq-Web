import { DEFAULT_PLANS } from '@/auth/permissions';
import { STORE_KEY } from '@/lib/format';
import { loadStoredAssets, putFiles } from '@/lib/mediaDb';
import type { DemoState, UserSettings } from '@/lib/types';
import type { StoreRepository } from '@/lib/repositories/StoreRepository';

export const DEFAULT_USER_SETTINGS: UserSettings = {
  streamQuality: 'high',
  downloadQuality: 'normal',
  dataSaver: false,
  wifiOnly: true,
  autoplay: true,
  gapless: true,
  replayGain: true,
  eq: 'Phẳng',
  crossfade: 0,
  notifSecurity: true,
  notifReleases: true,
  notifPremium: true,
  notifSystem: true,
  lang: 'vi',
};

export function createEmptyState(): DemoState {
  return {
    artists: [],
    companies: [],
    genres: [],
    tracks: [],
    users: [],
    reports: [],
    artistReports: [],
    lists: [],
    banners: [],
    rooms: [],
    exports: [],
    orders: [],
    subscriptions: [],
    spotlight: '',
    ranking: [],
    plans: DEFAULT_PLANS.map((p) => ({ ...p })),
    audit: [],
    accountProfiles: {},
    favorites: [],
    followingArtistIds: [],
    followingPublisherIds: [],
    followingUserIds: [],
    followerUserIds: [],
    userPlaylists: [],
    userSettings: { ...DEFAULT_USER_SETTINGS },
    seen: 0,
  };
}

export function clearStaleLocalSnapshot(): void {
  try {
    localStorage.removeItem(STORE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadLocalState(): DemoState {
  return createEmptyState();
}

export function persistLocalState(_next: DemoState): boolean {
  void _next;
  // Không tự lưu dữ liệu demo cục bộ — toàn bộ dữ liệu đi trực tiếp qua Firebase.
  return true;
}

/**
 * Tầng lưu trữ trống fallback khi thiếu cấu hình Firebase (tuyệt đối không tự sinh dữ liệu demo).
 */
export const localRepository: StoreRepository = {
  mode: 'local',
  loadInitial: loadLocalState,
  persistSnapshot: persistLocalState,
  reset: createEmptyState,
  loadMediaAssets(keys: string[]) {
    return loadStoredAssets(keys);
  },
  saveMediaAssets(files: Array<[string, File]>) {
    return putFiles(files);
  },
};
