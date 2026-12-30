import { createContext, useContext } from 'react';
import type {
  AccountProfile,
  AdminRole,
  BannerTargetType,
  DemoState,
  EditorialList,
  PlaylistAccess,
  RoleKey,
  TierPlan,
  Track,
  UserSettings,
} from '@/lib/types';
import type { FirestoreSyncPort } from '@/lib/repositories/StoreRepository';

export type ReviewDecision = 'approve' | 'reject' | 'remove';

export interface DemoStoreContextValue {
  data: DemoState;
  firestoreRepo: FirestoreSyncPort | null;
  activeUid: string | null;
  mediaURLs: Map<string, string>;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  artistName: (t: Track) => string;
  companyName: (t: Track) => string;
  visibleLists: () => EditorialList[];
  publishedSongs: () => Track[];
  currentProfile: (role: RoleKey) => { name: string; email: string; avatarUrl?: string; gender: string; birthDate: string };
  effectiveQualityLabel: (role: RoleKey) => string;
  saveFiles: (files: Array<[string, File]>, folder?: string) => Promise<Map<string, string>>;
  saveTrack: (track: Track, isNew: boolean, actionLabel: string, role: RoleKey) => void;
  recordPlay: (songId: string) => void;
  reviewTrack: (trackId: string, decision: ReviewDecision, note: string, role: RoleKey) => void;
  resolveReport: (reportId: string, result: 'dismissed' | 'resolved', note: string, role: RoleKey) => void;
  saveEditorialList: (
    id: string,
    patch: { name: string; enabled: boolean; art: number; cover: string | null },
    role: RoleKey
  ) => void;
  updateSpotlight: (listId: string, role: RoleKey) => void;
  reorderEditorialLists: (orderedIds: string[], movedName: string, newPosition: number, role: RoleKey) => void;
  reorderRanking: (orderedIds: string[], movedName: string, newPosition: number, role: RoleKey) => void;
  addToRanking: (trackId: string, role: RoleKey) => void;
  removeFromRanking: (trackId: string, role: RoleKey) => void;
  updatePlanTier: (index: number, nextPlan: TierPlan, auditNote: string | undefined, role: RoleKey) => void;
  saveArtistProfile: (
    artistId: string,
    patch: { name: string; bio: string; verified?: boolean; cover: string | null },
    role: RoleKey
  ) => void;
  saveCompany: (companyId: string, patch: { name: string; rep: string; active: boolean }, role: RoleKey) => void;
  updateUserAccess: (
    userId: string,
    patch: { locked: boolean; role: AdminRole; note: string },
    auditWhat: string,
    role: RoleKey
  ) => void;
  changePassword: (role: RoleKey) => void;
  updateSettings: (patch: Partial<UserSettings>, toastMsg?: string) => void;
  updateAccountProfile: (role: RoleKey, profile: AccountProfile) => void;
  toggleFavorite: (trackId: string, role: RoleKey) => void;
  toggleFollowArtist: (artistId: string, role?: RoleKey, activeArtistId?: string) => void;
  toggleFollowPublisher: (publisherId: string, role?: RoleKey, activePublisherId?: string) => void;
  toggleFollowUser: (targetUid: string, targetName?: string, role?: RoleKey) => void;
  createUserPlaylist: (name: string, access: PlaylistAccess, role: RoleKey, songIds?: string[]) => void;
  addSongToPlaylist: (playlistId: string, songId: string, role: RoleKey) => void;
  updateUserPlaylist: (id: string, name: string, access: PlaylistAccess, role: RoleKey) => void;
  exportPersonalData: (role: RoleKey) => void;
  sendFeedback: (kind: string, title: string, reason: string, role: RoleKey) => void;
  createGenre: (name: string, role: RoleKey) => void;
  deleteGenre: (id: string, role: RoleKey) => boolean;
  createRoom: (name: string, songId: string, role: RoleKey) => void;
  closeRoom: (id: string, lockHost: boolean, role: RoleKey) => void;
  createBanner: (title: string, subtitle: string, targetType: BannerTargetType, attachment: string, role: RoleKey) => void;
  toggleBanner: (id: string, role: RoleKey) => void;
  deleteBanner: (id: string, role: RoleKey) => void;
  submitArtistReport: (songId: string, reason: string, role: RoleKey) => void;
  resolveArtistReport: (id: string, reply: string, role: RoleKey) => void;
  markNotificationsSeen: () => void;
  resetDemo: () => void;
}

export const DemoStoreContext = createContext<DemoStoreContextValue | null>(null);

export function useDemoStore(): DemoStoreContextValue {
  const ctx = useContext(DemoStoreContext);
  if (!ctx) throw new Error('useDemoStore must be used inside DemoStoreProvider');
  return ctx;
}
