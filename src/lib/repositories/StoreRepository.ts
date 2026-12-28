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
  OrderRecord,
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
}
