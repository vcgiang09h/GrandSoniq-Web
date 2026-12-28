import { STORE_KEY } from '@/lib/format';
import { loadStoredAssets, putFiles } from '@/lib/mediaDb';
import { DEFAULT_SETTINGS, initialData } from '@/lib/seedData';
import type { DemoState } from '@/lib/types';
import type { StoreRepository } from '@/lib/repositories/StoreRepository';

export function loadLocalState(): DemoState {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return initialData();
    const parsed = JSON.parse(raw) as DemoState;
    if (!parsed.tracks || !parsed.artists || !parsed.plans) return initialData();
    if (!parsed.userSettings) parsed.userSettings = { ...DEFAULT_SETTINGS };
    if (!parsed.favorites) parsed.favorites = ['t0', 't1'];
    if (!parsed.userPlaylists) {
      parsed.userPlaylists = [{ id: 'up_1', name: 'Nhạc nghe buổi tối', access: 'private', songs: ['t0', 't6'] }];
    }
    if (!parsed.accountProfiles) parsed.accountProfiles = {};
    return parsed;
  } catch {
    return initialData();
  }
}

export function persistLocalState(next: DemoState): boolean {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/**
 * Triển khai `StoreRepository` cục bộ bằng `localStorage` + `IndexedDB`.
 * Dùng mặc định khi chưa bật Firestore hoặc khi chạy demo offline.
 */
export const localRepository: StoreRepository = {
  mode: 'local',
  loadInitial: loadLocalState,
  persistSnapshot: persistLocalState,
  reset() {
    const fresh = initialData();
    persistLocalState(fresh);
    return fresh;
  },
  loadMediaAssets(keys: string[]) {
    return loadStoredAssets(keys);
  },
  saveMediaAssets(files: Array<[string, File]>) {
    return putFiles(files);
  },
};
