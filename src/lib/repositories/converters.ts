import {
  Timestamp,
  type DocumentData,
  type FirestoreDataConverter,
  type QueryDocumentSnapshot,
  type SnapshotOptions,
} from 'firebase/firestore';
import {
  DEFAULT_GUEST_PREVIEW_SECONDS,
  DEFAULT_PLANS,
  resolveGuestPreviewSeconds,
} from '@/auth/permissions';
import type {
  AdminRole,
  Artist,
  ArtistReport,
  AuditEntry,
  BannerTargetType,
  Company,
  EditorialList,
  ExportLog,
  Genre,
  HomeBanner,
  ListeningRoom,
  OrderRecord,
  ReportRecord,
  SubscriptionRecord,
  TierPlan,
  Track,
  TrackStatus,
  UserPlaylist,
  UserRecord,
} from '@/lib/types';
import type { DiscoveryConfig } from '@/lib/repositories/StoreRepository';

/**
 * Bảng tên collection chuẩn theo `firestore.rules` chính thức của project `grandsoniq`.
 */
export const COLLECTIONS = {
  songs: 'songs',
  songArtists: 'song_artists',
  songAudioTiers: 'song_audio_tiers',
  albums: 'albums',
  artists: 'artists',
  publishers: 'publishers',
  genres: 'genres',
  tracks: 'tracks',
  users: 'users',
  userRoles: 'user_roles',
  userSettings: 'user_settings',
  profileVisibility: 'profile_visibility',
  userFavorites: 'user_favorite_songs',
  userRecentPlays: 'user_recent_plays',
  userFollowingUsers: 'user_following_users',
  userFollowingArtists: 'user_following_artists',
  userFollowingPublishers: 'user_following_publishers',
  userDailyUsage: 'user_daily_usage',
  userPlaylists: 'playlists',
  playlists: 'playlists',
  playlistSongs: 'playlist_songs',
  reports: 'feedback_reports',
  artistReports: 'feedback_reports',
  tierPolicies: 'tier_policies',
  homeBanners: 'home_banners',
  listeningRooms: 'listening_rooms',
  roomMembers: 'room_members',
  roomQueue: 'room_queue',
  blends: 'blends',
  comments: 'comments',
  orders: 'payment_orders',
  subscriptions: 'subscriptions',
  exportLogs: 'data_export_logs',
  auditLogs: 'audit_logs',
  config: 'config',
} as const;

export const DISCOVERY_DOC_ID = 'discovery';

export const BANNED_CAMEL_CASE_KEYS = [
  'displayName', 'avatarUrl', 'listeningTier', 'isPremium', 'premiumActivatedAt', 'premiumUntil',
  'accountStatus', 'isLocked', 'lockReason', 'lockedAt', 'createdAt', 'updatedAt',
  'emailVerified', 'emailVerifiedAt', 'birthDate', 'adminRoles', 'managedArtistIds',
  'isPrivateListening', 'currentSongId', 'currentSongTitle', 'currentSongArtist', 'currentSongCover',
  'listenedTrackCount', 'totalViews', 'topArtists', 'recentSongIds',
  'favoriteSongIds', 'favoriteArtistIds', 'followingArtistIds', 'followingUserIds',
  'savedAlbumIds', 'savedPlaylistIds', 'followerCount', 'followingCount',
  'fcmTokens', 'fcmUpdatedAt', 'notificationSettings',
  'profileSetupCompleted', 'profileDetailsCompleted', 'recentReactionEmoji',
  'playCount', 'songIds', 'ownerId', 'ownerUid', 'artistId', 'publisherId',
  'moderationStatus', 'submittedByUid', 'reviewedBy', 'reviewedAt', 'reviewNote',
  'roleCode', 'userId', 'grantedBy', 'grantedAt',
  'imageUrl', 'targetType', 'targetId', 'isActive', 'updatedBy',
  'hostId', 'memberIds', 'matchPercent', 'blendedSongIds', 'dateKey',
  'languageCode', 'audioQuality', 'wifiOnlyDownload', 'dataSaver',
] as const;

export function findBannedCamelCaseKeys(payload: Record<string, unknown>): string[] {
  const banned = new Set<string>(BANNED_CAMEL_CASE_KEYS);
  return Object.keys(payload).filter((key) => banned.has(key));
}

const PLACEHOLDER_IMAGE_PATTERNS = [
  'logo.svg',
  'logo.png',
  'member-avatar',
  'default_avatar',
  'avatar_default',
];

/**
 * Kiểm tra ảnh thật từ DB — bỏ qua chuỗi rỗng và các ảnh placeholder mặc định.
 */
export function isRealImageUrl(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return !PLACEHOLDER_IMAGE_PATTERNS.some((pat) => lower.includes(pat));
}

export function isRemoteMediaUrl(value?: string | null): boolean {
  if (!value) return false;
  return value.startsWith('http://') || value.startsWith('https://');
}

export interface ParsedAudioTierEntry {
  songId: string;
  normal?: string;
  high?: string;
  lossless?: string;
}

/**
 * Hỗ trợ đầy đủ cả 3 dạng document thực tế trong `song_audio_tiers`:
 * 1) `{ song_id, quality_tier, audio_url }` (3NF từng dòng — seed script)
 * 2) `{ song_id, normal_url, high_url, lossless_url }` (app Android / Studio upload)
 * 3) `{ normal: url | { audio_url }, high: ..., lossless: ... }` (nested map)
 */
export function parseAudioTierDoc(docId: string, raw: Record<string, unknown>): ParsedAudioTierEntry {
  const songId = typeof raw.song_id === 'string' && raw.song_id.trim()
    ? raw.song_id.trim()
    : docId.split('__')[0] || docId;
  const result: ParsedAudioTierEntry = { songId };

  const directUrl = typeof raw.audio_url === 'string' ? raw.audio_url.trim() : '';
  const tier = typeof raw.quality_tier === 'string' ? raw.quality_tier.toLowerCase() : '';
  if (directUrl) {
    if (tier === 'normal') result.normal = directUrl;
    else if (tier === 'lossless') result.lossless = directUrl;
    else result.high = directUrl;
  }

  for (const key of ['normal', 'high', 'lossless'] as const) {
    const suffixed = raw[`${key}_url`];
    if (typeof suffixed === 'string' && suffixed.trim()) {
      result[key] = result[key] || suffixed.trim();
      continue;
    }
    const camel = raw[`${key}Url`];
    if (typeof camel === 'string' && camel.trim()) {
      result[key] = result[key] || camel.trim();
      continue;
    }
    const nested = raw[key];
    const nestedUrl =
      typeof nested === 'string'
        ? nested.trim()
        : typeof nested === 'object' && nested !== null && typeof (nested as Record<string, unknown>).audio_url === 'string'
          ? String((nested as Record<string, unknown>).audio_url).trim()
          : '';
    if (nestedUrl) {
      result[key] = result[key] || nestedUrl;
    }
  }

  return result;
}

export function toEpochMs(value: unknown, fallback: number = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const candidate = (value as { toMillis?: unknown }).toMillis;
    if (typeof candidate === 'function') {
      const ms = candidate.call(value);
      if (typeof ms === 'number' && Number.isFinite(ms)) return ms;
    }
  }
  if (value instanceof Date) {
    const ms = value.getTime();
    return Number.isFinite(ms) ? ms : fallback;
  }
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const asNum = Number(value);
    if (Number.isFinite(asNum)) return asNum;
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

export function toTimestamp(ms: number): Timestamp {
  return Timestamp.fromMillis(Number.isFinite(ms) ? ms : Date.now());
}

function stableIndex(seed: string, mod: number): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return hash % mod;
}

function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : value == null ? fallback : String(value);
}

function strArray(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

function normalizeStatus(value: unknown, fallback: TrackStatus = 'approved'): TrackStatus {
  const s = str(value, fallback).toLowerCase();
  if (s === 'draft' || s === 'ready' || s === 'pending' || s === 'approved' || s === 'rejected' || s === 'removed') {
    return s;
  }
  return fallback;
}

function normalizeDurationSec(raw: Record<string, unknown>): number | undefined {
  const msRaw = raw.duration_ms ?? raw.durationMs;
  if (msRaw !== undefined && msRaw !== null && msRaw !== '') {
    const msNum = Number(msRaw);
    if (Number.isFinite(msNum) && msNum > 0) {
      return Math.round(msNum / 1000);
    }
  }
  const durRaw = raw.duration;
  if (durRaw !== undefined && durRaw !== null && durRaw !== '') {
    const durNum = Number(durRaw);
    if (Number.isFinite(durNum) && durNum > 0) {
      return durNum > 1200 ? Math.round(durNum / 1000) : Math.round(durNum);
    }
  }
  return undefined;
}

function extractAudioUrl(raw: Record<string, unknown>): string | undefined {
  const direct = raw.audio_url ?? raw.audioUrl ?? raw.audio;
  if (typeof direct === 'string' && direct.trim()) return direct;
  const tiers = (raw.audio_urls ?? raw.audioUrls) as Record<string, unknown> | undefined;
  if (tiers && typeof tiers === 'object') {
    for (const k of ['high', 'normal', 'lossless']) {
      if (typeof tiers[k] === 'string' && (tiers[k] as string).trim()) {
        return tiers[k] as string;
      }
    }
  }
  return undefined;
}

function normalizeAdminRole(raw: Record<string, unknown>): AdminRole {
  const lists = [raw.admin_roles, raw.adminRoles, raw.roles];
  for (const list of lists) {
    if (Array.isArray(list)) {
      const lower = list.map((x) => String(x).toLowerCase());
      if (lower.includes('admin')) return 'admin';
      if (lower.includes('editor')) return 'editor';
      if (lower.includes('publisher')) return 'publisher';
      if (lower.includes('artist')) return 'artist';
    }
  }
  const r = str(raw.role, 'listener').toLowerCase();
  if (r === 'admin' || r === 'editor' || r === 'publisher' || r === 'artist') return r;
  return 'listener';
}

export function mapSongDoc(id: string, raw: Record<string, unknown>): Track {
  const audioTiersRaw = (raw.audio_urls ?? raw.audioUrls ?? raw.audioTiers) as Record<string, unknown> | undefined;
  const cover = raw.cover_url ?? raw.coverUrl ?? raw.cover;
  const canvasRaw = str(raw.short_video_url ?? raw.shortVideoUrl ?? raw.canvas_url ?? raw.canvasUrl);
  const mvRaw = str(raw.mv_url ?? raw.mvUrl);
  const lyricsRaw = str(raw.lyrics);
  const artistNameVal = str(raw.artist_name ?? raw.artistName);
  const publisherNameVal = str(raw.publisher_name ?? raw.publisherName);
  return {
    id,
    name: str(raw.title ?? raw.name, 'Không tên'),
    artist: str(raw.artist_id ?? raw.artistId ?? raw.artist),
    artistName: artistNameVal || undefined,
    art: typeof raw.art === 'number' ? raw.art : stableIndex(id, 10),
    publisher: str(raw.publisher_id ?? raw.publisherId ?? raw.publisher),
    publisherName: publisherNameVal || undefined,
    plays: Number(raw.play_count ?? raw.playCount ?? raw.plays ?? 0) || 0,
    genreId: str(raw.genre_id ?? raw.genreId) || undefined,
    genre: str(raw.genre ?? raw.genre_name ?? raw.genreName, 'Khác'),
    isPremium: Boolean(raw.is_premium ?? raw.isPremium ?? false),
    audioTiers: audioTiersRaw
      ? {
          normal: Boolean(audioTiersRaw.normal),
          high: Boolean(audioTiersRaw.high),
          lossless: Boolean(audioTiersRaw.lossless),
        }
      : undefined,
    audioUrls: audioTiersRaw
      ? {
          normal: str(audioTiersRaw.normal) || undefined,
          high: str(audioTiersRaw.high) || undefined,
          lossless: str(audioTiersRaw.lossless) || undefined,
        }
      : undefined,
    hasCanvas: Boolean(canvasRaw || raw.has_canvas || raw.hasCanvas),
    hasLyrics: Boolean(lyricsRaw || raw.has_lyrics || raw.hasLyrics),
    canvasUrl: canvasRaw || undefined,
    mvUrl: mvRaw || undefined,
    lyrics: lyricsRaw || undefined,
    submittedByUid: str(raw.submitted_by_uid ?? raw.submittedByUid) || undefined,
    kind: 'Bài hát',
    songs: [],
    status: normalizeStatus(raw.moderation_status ?? raw.moderationStatus ?? raw.status, 'approved'),
    created: toEpochMs(raw.created_at ?? raw.createdAt ?? raw.release_date ?? raw.releaseDate ?? raw.created, 0),
    note: str(raw.review_note ?? raw.reviewNote ?? raw.note) || undefined,
    reviewer: str(raw.reviewed_by ?? raw.reviewedBy ?? raw.reviewer) || undefined,
    cover: typeof cover === 'string' && cover.trim() ? cover : null,
    audio: extractAudioUrl(raw),
    fileName: str(raw.file_name ?? raw.fileName) || undefined,
    duration: normalizeDurationSec(raw),
  };
}

export function mapAlbumDoc(id: string, raw: Record<string, unknown>): Track {
  const cover = raw.cover_url ?? raw.coverUrl ?? raw.cover;
  const artistNameVal = str(raw.artist_name ?? raw.artistName);
  const publisherNameVal = str(raw.publisher_name ?? raw.publisherName);
  return {
    id,
    name: str(raw.title ?? raw.name, 'Album'),
    artist: str(raw.artist_id ?? raw.artistId ?? raw.artist),
    artistName: artistNameVal || undefined,
    art: typeof raw.art === 'number' ? raw.art : stableIndex(id, 10),
    publisher: str(raw.publisher_id ?? raw.publisherId ?? raw.publisher),
    publisherName: publisherNameVal || undefined,
    plays: Number(raw.play_count ?? raw.playCount ?? raw.plays ?? 0) || 0,
    genreId: str(raw.genre_id ?? raw.genreId) || undefined,
    genre: str(raw.genre ?? raw.genre_name ?? raw.genreName, 'Album'),
    isPremium: Boolean(raw.is_premium ?? raw.isPremium ?? false),
    kind: 'Album',
    songs: strArray(raw.song_ids ?? raw.songIds ?? raw.songs),
    status: normalizeStatus(raw.moderation_status ?? raw.moderationStatus ?? raw.status, 'approved'),
    created: toEpochMs(raw.release_date ?? raw.releaseDate ?? raw.created_at ?? raw.createdAt ?? raw.created, 0),
    note: str(raw.review_note ?? raw.reviewNote ?? raw.note) || undefined,
    reviewer: str(raw.reviewed_by ?? raw.reviewedBy ?? raw.reviewer) || undefined,
    cover: typeof cover === 'string' && cover.trim() ? cover : null,
  };
}

// ── Strictly snake_case `toFirestore()` converters (tuân thủ `bannedCamelCaseKeys` trong `firestore.rules`) ──

export const artistConverter: FirestoreDataConverter<Artist> = {
  toFirestore(entity: Artist): DocumentData {
    return {
      name: entity.name,
      bio: entity.bio,
      is_verified: entity.verified,
      avatar_url: entity.cover ?? null,
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): Artist {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const coverVal = str(raw.avatar_url ?? raw.avatarUrl ?? raw.cover_url ?? raw.coverUrl ?? raw.cover);
    return {
      id: snapshot.id,
      name: str(raw.name ?? raw.display_name ?? raw.displayName, 'Nghệ sĩ'),
      photo: typeof raw.photo === 'number' ? raw.photo : stableIndex(snapshot.id, 6),
      bio: str(raw.bio),
      verified: Boolean(raw.is_verified ?? raw.isVerified ?? raw.verified ?? false),
      hasRealAvatar: Boolean(coverVal),
      cover: coverVal || null,
    };
  },
};

export const companyConverter: FirestoreDataConverter<Company> = {
  toFirestore(entity: Company): DocumentData {
    return {
      name: entity.name,
      representative_name: entity.rep,
      status: entity.active ? 'active' : 'suspended',
      is_verified: Boolean(entity.verified),
      ...(entity.logoUrl !== undefined ? { logo_url: entity.logoUrl ?? '' } : {}),
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): Company {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const statusStr = str(raw.status, 'active').toLowerCase();
    const logoRaw = str(raw.logo_url ?? raw.logoUrl ?? raw.avatar_url ?? raw.avatarUrl);
    const repUid = str(raw.representative_uid ?? raw.representativeUid);
    return {
      id: snapshot.id,
      name: str(raw.name ?? raw.company_name ?? raw.companyName, 'Đơn vị phát hành'),
      rep: str(raw.representative_name ?? raw.rep ?? raw.owner_name, 'Chưa cập nhật'),
      active: statusStr !== 'suspended' && raw.active !== false && raw.is_active !== false,
      verified: Boolean(raw.is_verified ?? raw.isVerified ?? raw.verified ?? false),
      logoUrl: logoRaw && isRealImageUrl(logoRaw) ? logoRaw : null,
      ...(repUid ? { representativeUid: repUid } : {}),
    };
  },
};

export const genreConverter: FirestoreDataConverter<Genre> = {
  toFirestore(entity: Genre): DocumentData {
    return { name: entity.name };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): Genre {
    const raw = snapshot.data(options) as Record<string, unknown>;
    return {
      id: snapshot.id,
      name: str(raw.name ?? raw.title, snapshot.id),
    };
  },
};

export const trackConverter: FirestoreDataConverter<Track> = {
  toFirestore(entity: Track): DocumentData {
    const isAlbum = entity.kind === 'Album';
    const base: DocumentData = {
      id: entity.id,
      title: entity.name,
      artist_id: entity.artist,
      artist_name: entity.artistName ?? '',
      publisher_id: entity.publisher,
      cover_url: entity.cover ?? '',
      moderation_status: entity.status,
      review_note: entity.note ?? '',
      reviewed_by: entity.reviewer ?? '',
      created_at: toTimestamp(entity.created),
      genre: entity.genre,
      genre_id: entity.genreId ?? '',
      is_premium: Boolean(entity.isPremium),
    };
    if (entity.submittedByUid) {
      base.submitted_by_uid = entity.submittedByUid;
    }
    if (isAlbum) {
      base.song_ids = [...entity.songs];
      base.release_date = toTimestamp(entity.created);
    } else {
      base.play_count = entity.plays;
      if (entity.audio) base.audio_url = entity.audio;
      if (entity.duration) base.duration_ms = Math.round(entity.duration * 1000);
      if (entity.canvasUrl !== undefined) base.short_video_url = entity.canvasUrl;
      if (entity.mvUrl !== undefined) base.mv_url = entity.mvUrl;
      if (entity.lyrics !== undefined) base.lyrics = entity.lyrics;
    }
    return base;
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): Track {
    const raw = snapshot.data(options) as Record<string, unknown>;
    if (raw.kind === 'Album' || Array.isArray(raw.song_ids) || Array.isArray(raw.songIds)) {
      return mapAlbumDoc(snapshot.id, raw);
    }
    return mapSongDoc(snapshot.id, raw);
  },
};

export const userConverter: FirestoreDataConverter<UserRecord> = {
  toFirestore(entity: UserRecord): DocumentData {
    return {
      display_name: entity.name,
      email: entity.email,
      listening_tier: entity.tier === 'Premium' ? 'premium' : 'free',
      account_status: entity.locked ? 'locked' : 'active',
      lock_reason: entity.locked ? entity.note : '',
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): UserRecord {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const tierRaw = str(raw.listening_tier ?? raw.listeningTier ?? raw.tier, 'free').toLowerCase();
    const isPrem = tierRaw === 'premium' || Boolean(raw.is_premium ?? raw.isPremium);
    const accStatus = str(raw.account_status ?? raw.accountStatus, 'active').toLowerCase();
    const isLocked =
      accStatus === 'locked' ||
      accStatus === 'suspended' ||
      Boolean(raw.locked ?? raw.is_locked ?? raw.isLocked);
    const avatarRaw = str(raw.avatar_url ?? raw.avatarUrl);
    return {
      id: snapshot.id,
      name: str(raw.display_name ?? raw.displayName ?? raw.name ?? raw.email, 'Người dùng'),
      email: str(raw.email),
      ...(isRealImageUrl(avatarRaw) ? { avatarUrl: avatarRaw } : {}),
      tier: isPrem ? 'Premium' : 'Free',
      locked: isLocked,
      role: normalizeAdminRole(raw),
      note: str(raw.lock_reason ?? raw.lockReason ?? raw.note),
    };
  },
};

export const userPlaylistConverter: FirestoreDataConverter<UserPlaylist> = {
  toFirestore(entity: UserPlaylist): DocumentData {
    return {
      name: entity.name,
      is_public: entity.access === 'public',
      song_ids: entity.songs,
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): UserPlaylist {
    return mapPlaylistDoc(snapshot.id, snapshot.data(options) as Record<string, unknown>).personal;
  },
};

export const reportConverter: FirestoreDataConverter<ReportRecord> = {
  toFirestore(entity: ReportRecord): DocumentData {
    return {
      feedback_type: entity.kind,
      related_song_id: entity.target ?? '',
      title: entity.name,
      description: entity.reason,
      status: entity.status,
      resolution_note: entity.note ?? '',
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): ReportRecord {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const stRaw = str(raw.status, 'open').toLowerCase();
    const status: ReportRecord['status'] =
      stRaw === 'resolved' || stRaw === 'closed'
        ? 'resolved'
        : stRaw === 'dismissed'
          ? 'dismissed'
          : 'open';
    return {
      id: snapshot.id,
      kind: str(raw.category ?? raw.feedback_type ?? raw.kind, 'feedback'),
      target: str(raw.related_song_id ?? raw.target_id ?? raw.target) || undefined,
      name: str(raw.title ?? raw.name ?? raw.related_song_title, 'Phản hồi'),
      reason: str(raw.content ?? raw.description ?? raw.reason ?? raw.message),
      status,
      note: str(raw.resolution_note ?? raw.admin_reply ?? raw.note) || undefined,
    };
  },
};

export const artistReportConverter: FirestoreDataConverter<ArtistReport> = {
  toFirestore(entity: ArtistReport): DocumentData {
    return {
      feedback_type: 'song_issue',
      related_song_id: entity.songId,
      related_song_title: entity.songTitle,
      publisher_id: entity.publisherId,
      artist_id: entity.artistId,
      description: entity.reason,
      status: entity.status,
      admin_reply: entity.reply,
      created_at: toTimestamp(entity.at),
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): ArtistReport {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const stRaw = str(raw.status, 'open').toLowerCase();
    return {
      id: snapshot.id,
      songId: str(raw.related_song_id ?? raw.song_id ?? raw.songId),
      songTitle: str(raw.related_song_title ?? raw.song_title ?? raw.title ?? raw.songTitle),
      publisherId: str(raw.publisher_id ?? raw.publisherId),
      artistId: str(raw.artist_id ?? raw.artistId),
      reason: str(raw.description ?? raw.reason ?? raw.message),
      status: stRaw === 'resolved' || stRaw === 'closed' ? 'resolved' : 'open',
      reply: str(raw.admin_reply ?? raw.resolution_note ?? raw.reply),
      at: toEpochMs(raw.created_at ?? raw.createdAt ?? raw.at, 0),
    };
  },
};

export function mapPlaylistDoc(id: string, raw: Record<string, unknown>): {
  editorial: EditorialList;
  personal: UserPlaylist;
  ownerId: string;
  publisherId: string;
  ownerRole: string;
  category: string;
  isPublic: boolean;
} {
  const name = str(raw.name ?? raw.title, 'Playlist');
  const songs = strArray(raw.song_ids ?? raw.songIds ?? raw.songs);
  const coverVal = str(raw.cover_url ?? raw.coverUrl ?? raw.cover);
  const isPublic = raw.is_public !== false && raw.isPublic !== false && raw.enabled !== false;
  const ownerId = str(raw.owner_id ?? raw.ownerId);
  const publisherId = str(raw.publisher_id ?? raw.publisherId);
  const ownerRole = str(raw.owner_role ?? raw.ownerRole ?? raw.creator_role ?? raw.creatorRole).toLowerCase();
  const category = str(raw.category, 'user');
  return {
    editorial: {
      id,
      name,
      art: typeof raw.art === 'number' ? raw.art : stableIndex(id, 6),
      enabled: isPublic,
      removed: Boolean(raw.removed ?? false),
      cover: coverVal || null,
      songs,
      ...(ownerId ? { ownerId } : {}),
      ...(publisherId ? { publisherId } : {}),
      ...(ownerRole ? { ownerRole } : {}),
      category,
    },
    personal: {
      id,
      name,
      access: isPublic ? 'public' : raw.is_collaborative || raw.isCollaborative ? 'collab' : 'private',
      songs,
    },
    ownerId,
    publisherId,
    ownerRole,
    category,
    isPublic,
  };
}

/**
 * Chỉ cho phép các playlist công khai thuộc nhà phát hành / biên tập hệ thống,
 * loại bỏ hoàn toàn playlist cá nhân của người dùng (`category: 'user'`).
 */
export function isPublicPublisherPlaylist(
  list: EditorialList,
  companies: Company[] = [],
  options: { includeDisabled?: boolean } = {}
): boolean {
  if (list.removed) return false;
  if (!options.includeDisabled && !list.enabled) return false;

  const pubId = (list.publisherId || '').trim();
  if (pubId) {
    const matched = companies.find((c) => c.id === pubId);
    return matched ? matched.active : true;
  }

  const owner = (list.ownerId || '').trim();
  if (owner) {
    const matchedOwnerPub = companies.find((c) => c.id === owner || c.representativeUid === owner);
    if (matchedOwnerPub) return matchedOwnerPub.active;
    if (owner === 'system') return true;
  }

  if ((list.ownerRole || '').trim().toLowerCase() === 'publisher') {
    return true;
  }

  const cat = (list.category || 'user').trim().toLowerCase();
  return cat !== '' && cat !== 'user';
}

export const editorialListConverter: FirestoreDataConverter<EditorialList> = {
  toFirestore(entity: EditorialList): DocumentData {
    return {
      name: entity.name,
      cover_url: entity.cover ?? '',
      song_ids: entity.songs ?? [],
      is_public: entity.enabled,
      removed: Boolean(entity.removed),
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): EditorialList {
    return mapPlaylistDoc(snapshot.id, snapshot.data(options) as Record<string, unknown>).editorial;
  },
};

export const homeBannerConverter: FirestoreDataConverter<HomeBanner> = {
  toFirestore(entity: HomeBanner): DocumentData {
    return {
      title: entity.title,
      subtitle: entity.subtitle,
      target_type: entity.targetType,
      target_id: entity.targetId,
      is_active: entity.active,
      has_attachment: entity.hasAttachment,
      attachment_name: entity.attachmentName,
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): HomeBanner {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const rawType = str(raw.target_type ?? raw.targetType, 'news');
    const targetType: BannerTargetType =
      rawType === 'song' || rawType === 'album' || rawType === 'playlist' || rawType === 'artist' ? rawType : 'news';
    return {
      id: snapshot.id,
      title: str(raw.title ?? raw.name, 'Banner'),
      subtitle: str(raw.subtitle ?? raw.description),
      targetType,
      targetId: str(raw.target_id ?? raw.targetId),
      active: raw.active !== false && raw.is_active !== false && raw.isActive !== false,
      hasAttachment: Boolean(raw.has_attachment ?? raw.hasAttachment ?? raw.image_url ?? raw.imageUrl ?? false),
      attachmentName: str(raw.attachment_name ?? raw.attachmentName ?? raw.image_url ?? raw.imageUrl),
    };
  },
};

export const listeningRoomConverter: FirestoreDataConverter<ListeningRoom> = {
  toFirestore(entity: ListeningRoom): DocumentData {
    return {
      title: entity.name,
      host_id: entity.hostId,
      member_ids: [entity.hostId],
      max_members: 6,
      track_title: entity.track,
      is_playing: false,
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): ListeningRoom {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const memberIds = strArray(raw.member_ids ?? raw.memberIds);
    return {
      id: snapshot.id,
      name: str(raw.title ?? raw.room_name ?? raw.roomName ?? raw.name, 'Phòng nghe chung'),
      host: str(raw.host_name ?? raw.hostName ?? raw.host, 'Chủ phòng'),
      hostId: str(raw.host_id ?? raw.hostId),
      members: memberIds.length || Number(raw.members ?? 0) || 0,
      maxMembers: Number(raw.max_members ?? raw.maxMembers ?? 6) || 6,
      track: str(raw.track_title ?? raw.current_song_title ?? raw.currentSongTitle ?? raw.track_id ?? raw.current_song_id ?? raw.track),
      isPlaying: Boolean(raw.is_playing ?? raw.isPlaying ?? false),
      active: raw.is_active !== false && raw.isActive !== false && raw.active !== false,
    };
  },
};

export const orderConverter: FirestoreDataConverter<OrderRecord> = {
  toFirestore(entity: OrderRecord): DocumentData {
    return {
      user_id: entity.user,
      amount: entity.amount,
      created_at: toTimestamp(entity.created),
      status: entity.status,
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): OrderRecord {
    const raw = snapshot.data(options) as Record<string, unknown>;
    return {
      id: snapshot.id,
      user: str(raw.user_name ?? raw.userName ?? raw.user_email ?? raw.userEmail ?? raw.user_id ?? raw.userId ?? raw.user),
      amount: Number(raw.amount ?? raw.total_amount ?? raw.totalAmount ?? 0) || 0,
      created: toEpochMs(raw.created_at ?? raw.createdAt ?? raw.created, 0),
      status: str(raw.status, 'pending'),
    };
  },
};

export const subscriptionConverter: FirestoreDataConverter<SubscriptionRecord> = {
  toFirestore(entity: SubscriptionRecord): DocumentData {
    return {
      order_id: entity.orderId,
      user_id: entity.user,
      amount: entity.amount,
      status: entity.status,
      end_date: toTimestamp(entity.endDate),
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): SubscriptionRecord {
    const raw = snapshot.data(options) as Record<string, unknown>;
    const st = str(raw.status, 'active').toLowerCase();
    return {
      id: snapshot.id,
      orderId: str(raw.order_id ?? raw.orderId),
      user: str(raw.user_id ?? raw.userId ?? raw.user),
      amount: Number(raw.amount ?? 0) || 0,
      status: st === 'expired' || st === 'canceled' || st === 'cancelled' ? 'expired' : 'active',
      endDate: toEpochMs(raw.end_date ?? raw.endDate, 0),
    };
  },
};

export const exportLogConverter: FirestoreDataConverter<ExportLog> = {
  toFirestore(entity: ExportLog): DocumentData {
    return {
      uid_hash: entity.uidHash,
      playlist_count: entity.playlists,
      favorite_songs_count: entity.favorites,
      following_count: entity.following,
      exported_at: toTimestamp(entity.at),
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): ExportLog {
    const raw = snapshot.data(options) as Record<string, unknown>;
    return {
      id: snapshot.id,
      uidHash: str(raw.uid_hash ?? raw.uidHash ?? raw.user_id ?? 'Ẩn danh'),
      playlists: Number(raw.playlist_count ?? raw.playlists ?? 0) || 0,
      favorites: Number(raw.favorite_songs_count ?? raw.favorite_count ?? raw.favorites ?? 0) || 0,
      following: Number(raw.following_count ?? raw.following ?? 0) || 0,
      at: toEpochMs(raw.exported_at ?? raw.created_at ?? raw.createdAt ?? raw.at, 0),
    };
  },
};

export const auditEntryConverter: FirestoreDataConverter<AuditEntry> = {
  toFirestore(entry: AuditEntry): DocumentData {
    return {
      actor_name: entry.who,
      action: entry.what,
      target_name: entry.target,
      note: entry.note ?? '',
      created_at: toTimestamp(entry.at),
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): AuditEntry {
    const raw = snapshot.data(options) as Record<string, unknown>;
    return {
      who: str(raw.actor_name ?? raw.actorName ?? raw.who ?? raw.actor_uid ?? raw.actor_id, 'Hệ thống'),
      what: str(raw.action ?? raw.what),
      target: str(raw.target_name ?? raw.targetName ?? raw.target_id ?? raw.target),
      note: str(raw.note ?? raw.detail ?? raw.reason),
      at: toEpochMs(raw.created_at ?? raw.createdAt ?? raw.at, 0),
    };
  },
};

export const discoveryConfigConverter: FirestoreDataConverter<DiscoveryConfig> = {
  toFirestore(config: DiscoveryConfig): DocumentData {
    return {
      spotlight: config.spotlight,
      ranking: [...config.ranking],
      plans: config.plans.map((p) => ({ ...p })),
    };
  },
  fromFirestore(snapshot: QueryDocumentSnapshot, options?: SnapshotOptions): DiscoveryConfig {
    const raw = snapshot.data(options) as Record<string, unknown>;
    return {
      spotlight: str(raw.spotlight),
      ranking: strArray(raw.ranking),
      plans: Array.isArray(raw.plans) ? (raw.plans as DiscoveryConfig['plans']) : [],
    };
  },
};

export function resolveTierPlansFromDocs(
  docs: Array<{ id: string; data: Record<string, unknown> }>
): TierPlan[] {
  if (!docs.length) return DEFAULT_PLANS.map((p) => ({ ...p }));
  const guestDoc = docs.find((d) => d.id === 'guest')?.data;
  const freeDoc = docs.find((d) => d.id === 'free')?.data;
  const premDoc = docs.find((d) => d.id === 'premium')?.data;

  const rawPreview = freeDoc?.preview_seconds ?? guestDoc?.preview_seconds;
  const parsedPreview = Number(rawPreview);
  const guestPreview =
    Number.isFinite(parsedPreview) && parsedPreview > 0
      ? Math.max(DEFAULT_GUEST_PREVIEW_SECONDS, Math.round(parsedPreview))
      : DEFAULT_GUEST_PREVIEW_SECONDS;

  const guestAiRaw = Number(freeDoc?.guest_ai_limit ?? guestDoc?.daily_ai_playlist_limit ?? 0);
  const freeSkipRaw = Number(freeDoc?.daily_skip_limit ?? 6);
  const freeAiRaw = Number(freeDoc?.daily_ai_playlist_limit ?? 2);
  const premAiRaw = Number(premDoc?.daily_ai_playlist_limit ?? 50);

  return [
    {
      name: 'Khách',
      preview: guestPreview,
      ai: Number.isFinite(guestAiRaw) ? guestAiRaw : 0,
      quality:
        typeof freeDoc?.guest_quality === 'string' && freeDoc.guest_quality
          ? freeDoc.guest_quality
          : typeof guestDoc?.max_quality === 'string' && guestDoc.max_quality
            ? guestDoc.max_quality
            : '128 kbps',
    },
    {
      name: 'Free',
      skip: Number.isFinite(freeSkipRaw) ? freeSkipRaw : 6,
      ai: Number.isFinite(freeAiRaw) ? freeAiRaw : 2,
      quality:
        typeof freeDoc?.max_quality === 'string' && freeDoc.max_quality
          ? freeDoc.max_quality
          : 'Tiêu chuẩn',
    },
    {
      name: 'Premium',
      ai: Number.isFinite(premAiRaw) ? premAiRaw : 50,
      quality:
        typeof premDoc?.max_quality === 'string' && premDoc.max_quality
          ? premDoc.max_quality
          : 'Lossless',
    },
  ];
}

export function buildTierPolicyDocs(plans: TierPlan[]): {
  free: DocumentData;
  premium: DocumentData;
} {
  const guestPlan = plans[0];
  const freePlan = plans[1];
  const premPlan = plans[2];
  const previewSeconds = resolveGuestPreviewSeconds(plans);

  return {
    free: {
      preview_seconds: previewSeconds,
      guest_ai_limit: guestPlan?.ai ?? 0,
      guest_quality: guestPlan?.quality ?? '128 kbps',
      daily_skip_limit: freePlan?.skip ?? 6,
      daily_ai_playlist_limit: freePlan?.ai ?? 2,
      max_quality: freePlan?.quality ?? 'Tiêu chuẩn',
    },
    premium: {
      daily_ai_playlist_limit: premPlan?.ai ?? 50,
      max_quality: premPlan?.quality ?? 'Lossless',
    },
  };
}
