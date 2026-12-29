import type {
  AdminRole,
  Artist,
  ArtistReport,
  AuditEntry,
  Company,
  DemoState,
  EditorialList,
  ExportLog,
  Genre,
  HomeBanner,
  ListeningRoom,
  LiveJamQueueItem,
  OrderRecord,
  ProfilePrivacy,
  ReportRecord,
  RoleKey,
  SubscriptionRecord,
  TierPlan,
  Track,
  UserPlaylist,
  UserRecord,
  UserSettings,
} from '@/lib/types';

export interface AuditMeta {
  role: RoleKey;
  what: string;
  target: string;
  note?: string;
  actorUid?: string;
}

export interface MutationOptions {
  toast?: string;
  audit?: AuditMeta;
}

export interface DiscoveryConfig {
  spotlight: string;
  ranking: string[];
  plans: TierPlan[];
}

export interface TrackReviewPayload {
  trackId: string;
  decision: 'approve' | 'reject' | 'remove';
  note: string;
  reviewerName: string;
  audit: AuditMeta;
}

export interface ReportResolutionPayload {
  reportId: string;
  result: 'dismissed' | 'resolved';
  note: string;
  targetId?: string;
  kind: string;
  nextSpotlightId?: string;
  audit: AuditMeta;
}

export interface CloseRoomPayload {
  roomId: string;
  hostId: string;
  roomName: string;
  lockHost: boolean;
  audit: AuditMeta;
}

export interface MediaUploadResult {
  key: string;
  url: string;
}

export interface RepositoryStateListener {
  onPatch: (patch: Partial<DemoState>) => void;
  onError?: (error: Error) => void;
}

/**
 * Giao diện trừu tượng cho tầng lưu trữ dữ liệu của GrandSoniq Web.
 * - `local`: đọc/ghi đồng bộ trên `localStorage` + `IndexedDB` (chế độ demo offline).
 * - `firestore`: đọc/ghi Cloud Firestore + Firebase Storage (chế độ production / emulator).
 */
export interface StoreRepository {
  readonly mode: 'local' | 'firestore';
  loadInitial(): DemoState;
  persistSnapshot(state: DemoState): boolean;
  reset(): DemoState;
  loadMediaAssets(keys: string[]): Promise<Array<[string, string]>>;
  saveMediaAssets(files: Array<[string, File]>, folder?: string): Promise<Array<[string, string]>>;
}

export interface SubscribeOptions {
  uid?: string;
  role?: AdminRole | null;
  artistId?: string;
  publisherId?: string;
}

export interface FirestoreSyncPort {
  subscribe(listener: RepositoryStateListener, options?: SubscribeOptions): () => void;
  fetchPagedAudit(limitCount?: number): Promise<AuditEntry[]>;
  fetchPagedOrders(limitCount?: number): Promise<OrderRecord[]>;
  fetchPagedSubscriptions(limitCount?: number): Promise<SubscriptionRecord[]>;
  fetchPagedExports(limitCount?: number): Promise<ExportLog[]>;
  uploadMedia(files: Array<[string, File]>, folder?: string): Promise<MediaUploadResult[]>;
  saveTrack(track: Track, isNew: boolean, audit: AuditMeta): Promise<void>;
  incrementPlayCount(songId: string): Promise<void>;
  reviewTrack(payload: TrackReviewPayload): Promise<void>;
  resolveReport(payload: ReportResolutionPayload): Promise<void>;
  createGenre(genre: Genre, audit: AuditMeta): Promise<void>;
  deleteGenre(genreId: string, audit: AuditMeta): Promise<{ deleted: boolean; refCount?: number }>;
  createRoom(room: ListeningRoom, audit: AuditMeta): Promise<void>;
  closeRoom(payload: CloseRoomPayload): Promise<void>;
  saveEditorialList(list: EditorialList, audit: AuditMeta): Promise<void>;
  updateDiscoveryConfig(patch: Partial<DiscoveryConfig>, audit?: AuditMeta): Promise<void>;
  saveArtistProfile(artist: Artist, audit: AuditMeta): Promise<void>;
  saveCompany(company: Company, audit: AuditMeta): Promise<void>;
  updateUserAccess(
    userId: string,
    patch: { locked: boolean; role: AdminRole; note: string },
    audit: AuditMeta
  ): Promise<void>;
  createBanner(banner: HomeBanner, audit: AuditMeta): Promise<void>;
  updateBannerActive(bannerId: string, active: boolean, audit: AuditMeta): Promise<void>;
  deleteBanner(bannerId: string, audit: AuditMeta): Promise<void>;
  submitReport(report: ReportRecord, audit: AuditMeta): Promise<void>;
  submitArtistReport(report: ArtistReport, audit: AuditMeta): Promise<void>;
  resolveArtistReport(id: string, reply: string, audit: AuditMeta): Promise<void>;
  saveUserPlaylist(uid: string, playlist: UserPlaylist, audit?: AuditMeta): Promise<void>;
  updateUserSettings(uid: string, patch: Partial<UserSettings>): Promise<void>;
  saveUserDocPatch(uid: string, patch: Record<string, unknown>): Promise<void>;
  subscribeUsersAdmin(onUsers: (users: UserRecord[]) => void, onError?: (err: Error) => void): () => void;
  updateUserRecord(user: UserRecord, audit?: AuditMeta): Promise<void>;
  logExport(entry: ExportLog, audit: AuditMeta): Promise<void>;
  appendAudit(entry: AuditEntry): Promise<void>;

  // Extended community & listener modules (AI Playlist, Live Jam, Friends, Comments, Billing)
  subscribeDailyUsage(
    uid: string,
    dateKey: string,
    onChange: (usage: DailyUsageSnapshot) => void,
    onError?: (err: Error) => void
  ): () => void;
  incrementAiPlaylistUsage(uid: string, dateKey: string): Promise<number>;
  saveUserPlaylistWithSongs(uid: string, playlist: UserPlaylist, audit?: AuditMeta): Promise<void>;

  recordRecentPlay(uid: string, songId: string): Promise<void>;
  subscribeRecentPlays(
    uid: string,
    onChange: (plays: RecentPlayRecord[]) => void,
    onError?: (err: Error) => void
  ): () => void;

  subscribeLiveJamRoom(
    roomId: string,
    onChange: (room: LiveJamRoomSnapshot | null) => void,
    onError?: (err: Error) => void
  ): () => void;
  joinLiveJamRoom(roomId: string, uid: string): Promise<void>;
  updateLiveJamPermissions(
    roomId: string,
    uid: string,
    patch: { allowAdd?: boolean; allowReorder?: boolean; allowSkip?: boolean }
  ): Promise<void>;
  sendLiveJamReaction(roomId: string, uid: string, emoji: string): Promise<void>;
  subscribeRoomQueue(
    roomId: string,
    onChange: (items: LiveJamQueueItem[]) => void,
    onError?: (err: Error) => void
  ): () => void;
  addRoomQueueItem(roomId: string, item: LiveJamQueueItem, position: number, uid: string): Promise<void>;
  toggleRoomQueueVote(roomId: string, trackId: string, uid: string): Promise<void>;
  removeRoomQueueItem(roomId: string, trackId: string): Promise<void>;

  subscribePublicFriends(
    currentUid: string,
    onChange: (friends: FriendProfileRecord[]) => void,
    onError?: (err: Error) => void
  ): () => void;
  subscribeFollowingUserIds(
    uid: string,
    onChange: (ids: string[]) => void,
    onError?: (err: Error) => void
  ): () => void;
  subscribeFollowerUserIds(
    uid: string,
    onChange: (ids: string[]) => void,
    onError?: (err: Error) => void
  ): () => void;
  toggleFollowUser(followerUid: string, targetUid: string, isCurrentlyFollowing: boolean): Promise<void>;
  subscribeFollowingArtistIds(
    uid: string,
    onChange: (ids: string[]) => void,
    onError?: (err: Error) => void
  ): () => void;
  toggleFollowArtist(uid: string, artistId: string, isCurrentlyFollowing: boolean): Promise<void>;
  subscribeFollowingPublisherIds(
    uid: string,
    onChange: (ids: string[]) => void,
    onError?: (err: Error) => void
  ): () => void;
  toggleFollowPublisher(uid: string, publisherId: string, isCurrentlyFollowing: boolean): Promise<void>;
  saveBlendSession(
    uidA: string,
    uidB: string,
    matchPercent: number,
    blendedSongIds: string[],
    dateKey: string
  ): Promise<void>;
  subscribeProfilePrivacy(
    uid: string,
    onChange: (privacy: ProfilePrivacy, isPrivateListening: boolean) => void,
    onError?: (err: Error) => void
  ): () => void;
  updateProfilePrivacy(uid: string, privacy: ProfilePrivacy): Promise<void>;
  updatePrivateListening(uid: string, isPrivate: boolean): Promise<void>;

  subscribeUserOrders(
    uid: string,
    onChange: (orders: OrderRecord[]) => void,
    onError?: (err: Error) => void
  ): () => void;
  subscribeUserSubscriptions(
    uid: string,
    onChange: (subs: SubscriptionRecord[]) => void,
    onError?: (err: Error) => void
  ): () => void;
}

export interface DailyUsageSnapshot {
  dateKey: string;
  skipsUsed: number;
  aiPlaylistsUsed: number;
}

export interface RecentPlayRecord {
  songId: string;
  playCountByUser: number;
  playedAt: number;
}

export interface LiveJamRoomSnapshot {
  id: string;
  title: string;
  hostId: string;
  memberIds: string[];
  maxMembers: number;
  trackId: string;
  trackTitle: string;
  trackArtist: string;
  isPlaying: boolean;
  positionMs: number;
  allowAdd: boolean;
  allowReorder: boolean;
  allowSkip: boolean;
  reactionCounts: Record<string, number>;
  lastReactionEmoji: string | null;
  lastReactionFrom: string | null;
  updatedAt: number;
}

export interface FriendProfileRecord {
  uid: string;
  name: string;
  email: string;
  avatarUrl?: string;
  isPrivateListening: boolean;
  currentSongId: string;
}
