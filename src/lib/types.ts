export type RoleKey =
  | 'guest'
  | 'free'
  | 'premium'
  | 'artist'
  | 'publisher'
  | 'editor'
  | 'admin'
  | 'expired'
  | 'locked';

export type AdminRole = 'listener' | 'artist' | 'publisher' | 'editor' | 'admin';

export type PageKey =
  | 'home'
  | 'library'
  | 'review'
  | 'catalog'
  | 'reports'
  | 'artist-reports'
  | 'users'
  | 'publishers'
  | 'artists'
  | 'genres'
  | 'tiers'
  | 'orders'
  | 'rooms'
  | 'exports'
  | 'audit'
  | 'curation'
  | 'banners'
  | 'profile'
  | 'releases'
  | 'company'
  | 'top'
  | 'ai-playlist'
  | 'friends'
  | 'premium'
  | 'settings';

export type TrackStatus = 'draft' | 'ready' | 'pending' | 'approved' | 'rejected' | 'removed';
export type TrackKind = 'Bài hát' | 'Album';

export interface TrackCredit {
  artistId: string;
  role: 'main' | 'featured' | 'composer' | 'producer';
  position?: number;
}

export interface AudioTiers {
  normal: boolean;
  high: boolean;
  lossless: boolean;
}

export interface AudioTierUrls {
  normal?: string;
  high?: string;
  lossless?: string;
}

export interface Track {
  id: string;
  name: string;
  artist: string;
  artistName?: string;
  art: number;
  publisher: string;
  publisherName?: string;
  plays: number;
  genreId?: string;
  genre: string;
  isPremium?: boolean;
  credits?: TrackCredit[];
  audioTiers?: AudioTiers;
  audioUrls?: AudioTierUrls;
  hasCanvas?: boolean;
  hasLyrics?: boolean;
  canvasUrl?: string;
  mvUrl?: string;
  lyrics?: string;
  submittedByUid?: string;
  kind: TrackKind;
  songs: string[];
  status: TrackStatus;
  created: number;
  note?: string;
  reviewer?: string;
  cover?: string | null;
  audio?: string;
  fileName?: string;
  duration?: number;
}

export interface Artist {
  id: string;
  name: string;
  photo: number;
  bio: string;
  verified: boolean;
  hasRealAvatar?: boolean;
  cover?: string | null;
}

export interface Company {
  id: string;
  name: string;
  rep: string;
  active: boolean;
  verified?: boolean;
  logoUrl?: string | null;
  representativeUid?: string;
}

export interface Genre {
  id: string;
  name: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  tier: 'Free' | 'Premium';
  locked: boolean;
  role: AdminRole;
  note: string;
}

export interface ReportRecord {
  id: string;
  kind: string;
  target?: string;
  name: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  note?: string;
  hidden?: boolean;
}

export interface ArtistReport {
  id: string;
  songId: string;
  songTitle: string;
  publisherId: string;
  artistId: string;
  reason: string;
  status: 'open' | 'resolved';
  reply: string;
  at: number;
}

export interface EditorialList {
  id: string;
  name: string;
  art: number;
  enabled: boolean;
  removed?: boolean;
  cover?: string | null;
  songs?: string[];
  ownerId?: string;
  publisherId?: string;
  ownerRole?: string;
  category?: string;
}

export type BannerTargetType = 'news' | 'song' | 'album' | 'playlist' | 'artist';

export interface HomeBanner {
  id: string;
  title: string;
  subtitle: string;
  targetType: BannerTargetType;
  targetId: string;
  active: boolean;
  hasAttachment: boolean;
  attachmentName: string;
}

export interface ListeningRoom {
  id: string;
  name: string;
  host: string;
  hostId: string;
  members: number;
  maxMembers: number;
  track: string;
  isPlaying: boolean;
  active: boolean;
}

export interface ExportLog {
  id: string;
  uidHash: string;
  playlists: number;
  favorites: number;
  following: number;
  at: number;
}

export interface OrderRecord {
  id: string;
  user: string;
  amount: number;
  created: number;
  status: string;
}

export interface SubscriptionRecord {
  id: string;
  orderId: string;
  user: string;
  amount: number;
  status: 'active' | 'expired';
  endDate: number;
}

export interface TierPlan {
  name: string;
  preview?: number;
  skip?: number;
  ai: number;
  quality: string;
}

export interface AuditEntry {
  who: string;
  what: string;
  target: string;
  note?: string;
  at: number;
}

export interface AccountProfile {
  name?: string;
  email?: string;
  avatarUrl?: string;
  gender?: string;
  birthDate?: string;
}

export type PlaylistAccess = 'public' | 'link' | 'private' | 'collab';

export interface UserPlaylist {
  id: string;
  name: string;
  access: PlaylistAccess;
  songs: string[];
}

export interface UserSettings {
  streamQuality: 'normal' | 'high' | 'lossless';
  downloadQuality: 'normal' | 'high' | 'lossless';
  dataSaver: boolean;
  wifiOnly: boolean;
  autoplay: boolean;
  gapless: boolean;
  replayGain: boolean;
  eq: string;
  crossfade: number;
  notifSecurity: boolean;
  notifReleases: boolean;
  notifPremium: boolean;
  notifSystem: boolean;
  lang: 'vi' | 'en';
}

export interface DemoState {
  artists: Artist[];
  companies: Company[];
  genres: Genre[];
  tracks: Track[];
  users: UserRecord[];
  reports: ReportRecord[];
  artistReports: ArtistReport[];
  lists: EditorialList[];
  banners: HomeBanner[];
  rooms: ListeningRoom[];
  exports: ExportLog[];
  orders: OrderRecord[];
  subscriptions: SubscriptionRecord[];
  spotlight: string;
  ranking: string[];
  plans: TierPlan[];
  audit: AuditEntry[];
  accountProfiles: Partial<Record<RoleKey, AccountProfile>>;
  favorites: string[];
  followingArtistIds?: string[];
  followingPublisherIds?: string[];
  followingUserIds?: string[];
  followerUserIds?: string[];
  userPlaylists: UserPlaylist[];
  userSettings: UserSettings;
  seen: number;
}

export interface AccessSummary {
  roleKey: RoleKey;
  label: string;
  displayName: string;
  email: string;
  desc: string;
  rawTier: string;
  effectiveTier: 'free' | 'premium';
  adminRole: AdminRole | null;
  status: string;
  isLocked: boolean;
  isExpired: boolean;
  isExempt: boolean;
  workspaceMode: 'ADMIN' | 'EDITOR' | 'PUBLISHER' | 'ARTIST' | 'LISTENER';
  isAdminOnly: boolean;
  isRestrictedSocial: boolean;
  isRestrictedFriendsLiveJam: boolean;
  isRestrictedDiscoveryLibrary: boolean;
  isStrictGovernance: boolean;
}

export interface PermResult {
  ok: boolean;
  reason?: string;
  msg: string;
}

export type IconName =
  | 'check'
  | 'volume'
  | 'mute'
  | 'loop'
  | 'queue'
  | 'globe'
  | 'backTop'
  | 'chevron'
  | 'arrow'
  | 'outward'
  | 'logout'
  | 'grid'
  | 'people'
  | 'shield'
  | 'mic'
  | 'edit'
  | 'box'
  | 'search'
  | 'bell'
  | 'music'
  | 'card'
  | 'report'
  | 'clock'
  | 'controls'
  | 'calendar'
  | 'down'
  | 'download'
  | 'wave'
  | 'growth'
  | 'play'
  | 'pause'
  | 'prev'
  | 'next'
  | 'close'
  | 'plus'
  | 'menu'
  | 'disc'
  | 'chart'
  | 'headphones'
  | 'up'
  | 'sparkles'
  | 'heart'
  | 'timer'
  | 'share'
  | 'crown'
  | 'comment'
  | 'lock'
  | 'panelRight';

export interface AiPlaylistFilterSpec {
  suggestedTitle: string;
  suggestedDescription: string;
  includeGenres: string[];
  excludeGenres: string[];
  includeMoods: string[];
  excludeMoods: string[];
  includeKeywords: string[];
  includeArtistNames: string[];
  bpmMin?: number;
  bpmMax?: number;
  targetCount: number;
}

export type AiMatchLevel = 'EXACT' | 'RELAXED';

export interface AiMatchedTrack {
  track: Track;
  score: number;
  level: AiMatchLevel;
  reasons: string[];
}

export interface LiveJamQueueItem {
  id: string;
  trackId: string;
  title: string;
  artist: string;
  duration: number;
  addedBy: string;
  voters: string[];
}

export interface ProfilePrivacy {
  showPlaylists: boolean;
  showRecentArtists: boolean;
  showRecentSongs: boolean;
  showFollowLists: boolean;
}
