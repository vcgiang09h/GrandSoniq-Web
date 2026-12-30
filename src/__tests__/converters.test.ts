import { Timestamp, type QueryDocumentSnapshot } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import {
  COLLECTIONS,
  artistConverter,
  artistReportConverter,
  auditEntryConverter,
  buildTierPolicyDocs,
  companyConverter,
  discoveryConfigConverter,
  editorialListConverter,
  exportLogConverter,
  findBannedCamelCaseKeys,
  genreConverter,
  homeBannerConverter,
  isPublicPublisherPlaylist,
  isRealImageUrl,
  isRemoteMediaUrl,
  listeningRoomConverter,
  mapAlbumDoc,
  mapPlaylistDoc,
  mapSongDoc,
  orderConverter,
  parseAudioTierDoc,
  reportConverter,
  resolveTierPlansFromDocs,
  subscriptionConverter,
  toEpochMs,
  toTimestamp,
  trackConverter,
  userConverter,
  userPlaylistConverter,
} from '@/lib/repositories/converters';
import type { Artist, AuditEntry, Track } from '@/lib/types';

function mockSnap(id: string, data: Record<string, unknown>): QueryDocumentSnapshot {
  return {
    id,
    data: () => data,
  } as unknown as QueryDocumentSnapshot;
}

describe('firestore converters', () => {
  it('converts timestamps, dates, numbers, strings and fallbacks to epoch ms', () => {
    const ms = 1735344000000;
    const ts = Timestamp.fromMillis(ms);
    expect(toEpochMs(ts)).toBe(ms);
    expect(toEpochMs({ toMillis: () => ms })).toBe(ms);
    expect(toEpochMs(new Date(ms))).toBe(ms);
    expect(toEpochMs(ms)).toBe(ms);
    expect(toEpochMs(String(ms))).toBe(ms);
    expect(toEpochMs('2024-12-28T00:00:00.000Z')).toBe(ms);
    expect(toEpochMs(null, 42)).toBe(42);
    expect(toEpochMs('invalid', 42)).toBe(42);
    expect(toTimestamp(ms).toMillis()).toBe(ms);
  });

  it('detects remote media URLs vs local IndexedDB keys', () => {
    expect(isRemoteMediaUrl('https://res.cloudinary.com/is5xhlkn/image/upload/v1/cover.jpg')).toBe(true);
    expect(isRemoteMediaUrl('https://firebasestorage.googleapis.com/v0/b/x/o/y')).toBe(true);
    expect(isRemoteMediaUrl('http://127.0.0.1:9199/v0/b/x/o/y')).toBe(true);
    expect(isRemoteMediaUrl('local-asset-123')).toBe(false);
    expect(isRemoteMediaUrl(null)).toBe(false);
    expect(isRemoteMediaUrl(undefined)).toBe(false);
  });

  it('maps real snake_case albums and camelCase DB.docx songs accurately', () => {
    const createdMs = 1798295677000;
    const album = mapAlbumDoc('jiyS7iXH3WkQ9hVZ8D33', {
      artist_id: '3Uy88ctT3YUUxVNS3w4M',
      artist_name: 'DK Media',
      cover_url: 'https://res.cloudinary.com/is5xhlkn/image/upload/cover.jpg',
      created_at: Timestamp.fromMillis(createdMs),
      moderation_status: 'approved',
      publisher_id: 'pub_grandsoniq',
      release_date: Timestamp.fromMillis(createdMs),
      review_note: 'Đạt chuẩn phát hành',
      reviewed_by: 'demo_editor_free_01',
      song_ids: ['rq8wuC2oCym67TOyFZZj', 'PRYCZmxduPultsJKQAdQ'],
    });
    expect(album.kind).toBe('Album');
    expect(album.artist).toBe('3Uy88ctT3YUUxVNS3w4M');
    expect(album.artistName).toBe('DK Media');
    expect(album.publisher).toBe('pub_grandsoniq');
    expect(album.status).toBe('approved');
    expect(album.songs).toHaveLength(2);
    expect(album.created).toBe(createdMs);

    const song = mapSongDoc('song_001', {
      title: 'Chạy Ngay Đi',
      artistId: 'art_001',
      artistName: 'Sơn Tùng M-TP',
      genre: 'V-Pop',
      audioUrls: { normal: 'https://cdn/128.mp3', high: 'https://cdn/320.mp3' },
      coverUrl: 'https://cdn/cover.jpg',
      duration: 248000,
      playCount: 150000,
      isPremium: true,
      createdAt: Timestamp.fromMillis(createdMs),
    });
    expect(song.kind).toBe('Bài hát');
    expect(song.name).toBe('Chạy Ngay Đi');
    expect(song.audio).toBe('https://cdn/320.mp3');
    expect(song.duration).toBe(248);
    expect(song.plays).toBe(150000);
    expect(song.status).toBe('approved');

    const strDurSong = mapSongDoc('song_002', { title: 'Test', duration_ms: '217704' });
    expect(strDurSong.duration).toBe(218);
  });

  it('round-trips Track, Artist, Playlist, AuditEntry, and DiscoveryConfig safely', () => {
    const created = 1735344000000;
    const track: Track = {
      id: 't1',
      name: 'Nơi Này Có Anh',
      artist: 'a0',
      art: 0,
      publisher: 'p0',
      plays: 1000,
      genreId: 'vpop',
      genre: 'V-Pop',
      kind: 'Bài hát',
      songs: [],
      status: 'approved',
      created,
      cover: null,
    };

    const written = trackConverter.toFirestore(track) as Record<string, unknown>;
    expect(written.title).toBe('Nơi Này Có Anh');
    expect(written.moderation_status).toBe('approved');
    expect(written.created_at).toBeInstanceOf(Timestamp);

    const readBack = trackConverter.fromFirestore(mockSnap('t1', written));
    expect(readBack.id).toBe('t1');
    expect(readBack.created).toBe(created);
    expect(readBack.name).toBe('Nơi Này Có Anh');

    const artist: Artist = {
      id: 'a0',
      name: 'Sơn Tùng M-TP',
      photo: 0,
      bio: 'Ca sĩ',
      verified: true,
      cover: 'https://cdn/avatar.jpg',
      hasRealAvatar: true,
    };
    const artistDoc = artistConverter.toFirestore(artist) as Record<string, unknown>;
    expect(artistConverter.fromFirestore(mockSnap('a0', artistDoc))).toMatchObject({
      id: 'a0',
      name: 'Sơn Tùng M-TP',
      bio: 'Ca sĩ',
      verified: true,
      cover: 'https://cdn/avatar.jpg',
      hasRealAvatar: true,
    });

    const pl = mapPlaylistDoc('pl_1', {
      name: 'Nhạc chill',
      ownerId: 'system',
      category: 'mood',
      songIds: ['song_001'],
      isPublic: true,
    });
    expect(pl.editorial.enabled).toBe(true);
    expect(pl.editorial.songs).toEqual(['song_001']);

    const audit: AuditEntry = {
      who: 'Quản trị viên',
      what: 'Duyệt phát hành',
      target: 'Bài A',
      at: created,
    };
    const auditDoc = auditEntryConverter.toFirestore(audit) as Record<string, unknown>;
    expect(auditDoc.created_at).toBeInstanceOf(Timestamp);
    expect(auditEntryConverter.fromFirestore(mockSnap('log1', auditDoc))).toEqual({
      ...audit,
      note: '',
    });

    const discovery = discoveryConfigConverter.fromFirestore(mockSnap('discovery', {}));
    expect(discovery).toEqual({ spotlight: '', ranking: [], plans: [] });
    expect(COLLECTIONS.songs).toBe('songs');
    expect(COLLECTIONS.albums).toBe('albums');
    expect(COLLECTIONS.auditLogs).toBe('audit_logs');
    expect(COLLECTIONS.orders).toBe('payment_orders');
    expect(COLLECTIONS.homeBanners).toBe('home_banners');
    expect(COLLECTIONS.listeningRooms).toBe('listening_rooms');
    expect(COLLECTIONS.reports).toBe('feedback_reports');
    expect(COLLECTIONS.exportLogs).toBe('data_export_logs');
    expect(COLLECTIONS.tierPolicies).toBe('tier_policies');

    // Verify no banned camelCase keys leak from toFirestore() across ALL converters
    const samplePayloads: Record<string, Record<string, unknown>> = {
      track: written,
      artist: artistDoc,
      audit: auditDoc,
      company: companyConverter.toFirestore({
        id: 'pub_1',
        name: 'Sóng Records',
        rep: 'Khánh Duy',
        active: true,
        verified: true,
        logoUrl: 'https://cdn/logo.jpg',
      }) as Record<string, unknown>,
      genre: genreConverter.toFirestore({ id: 'vpop', name: 'V-Pop' }) as Record<string, unknown>,
      user: userConverter.toFirestore({
        id: 'u1',
        name: 'Thanh Hà',
        email: 'a@b.c',
        tier: 'Free',
        locked: false,
        role: 'listener',
        note: '',
      }) as Record<string, unknown>,
      userPlaylist: userPlaylistConverter.toFirestore({
        id: 'pl1',
        name: 'My List',
        access: 'public',
        songs: ['s1'],
      }) as Record<string, unknown>,
      report: reportConverter.toFirestore({
        id: 'r1',
        kind: 'bug_report',
        name: 'Lỗi',
        reason: 'Chi tiết',
        status: 'open',
      }) as Record<string, unknown>,
      artistReport: artistReportConverter.toFirestore({
        id: 'ar1',
        songId: 's1',
        songTitle: 'Bài 1',
        publisherId: 'pub_1',
        artistId: 'art_1',
        reason: 'Sửa lời',
        status: 'open',
        reply: '',
        at: created,
      }) as Record<string, unknown>,
      editorialList: editorialListConverter.toFirestore({
        id: 'ed1',
        name: 'Top Việt',
        art: 0,
        enabled: true,
        songs: ['s1'],
      }) as Record<string, unknown>,
      homeBanner: homeBannerConverter.toFirestore({
        id: 'b1',
        title: 'Banner',
        subtitle: 'Sub',
        targetType: 'news',
        targetId: '',
        active: true,
        hasAttachment: false,
        attachmentName: '',
      }) as Record<string, unknown>,
      listeningRoom: listeningRoomConverter.toFirestore({
        id: 'rm1',
        name: 'Phòng chill',
        host: 'A',
        hostId: 'u1',
        members: 1,
        maxMembers: 6,
        track: 'Bài 1',
        isPlaying: false,
        active: true,
      }) as Record<string, unknown>,
      order: orderConverter.toFirestore({
        id: 'o1',
        user: 'u1',
        amount: 59000,
        created,
        status: 'paid',
      }) as Record<string, unknown>,
      subscription: subscriptionConverter.toFirestore({
        id: 'sub1',
        orderId: 'o1',
        user: 'u1',
        amount: 59000,
        status: 'active',
        endDate: created,
      }) as Record<string, unknown>,
      exportLog: exportLogConverter.toFirestore({
        id: 'ex1',
        uidHash: 'hash',
        playlists: 2,
        favorites: 5,
        following: 3,
        at: created,
      }) as Record<string, unknown>,
    };

    for (const [name, payload] of Object.entries(samplePayloads)) {
      expect(findBannedCamelCaseKeys(payload), `${name} leaked banned camelCase keys`).toEqual([]);
    }
  });

  it('validates real image URLs and filters placeholder assets', () => {
    expect(isRealImageUrl('https://res.cloudinary.com/is5xhlkn/image/upload/v1/real.jpg')).toBe(true);
    expect(isRealImageUrl('')).toBe(false);
    expect(isRealImageUrl(null)).toBe(false);
    expect(isRealImageUrl('/assets/logo.svg')).toBe(false);
    expect(isRealImageUrl('/assets/logo.png')).toBe(false);
    expect(isRealImageUrl('https://cdn/member-avatar-1.png')).toBe(false);
    expect(isRealImageUrl('https://cdn/default_avatar.jpg')).toBe(false);
    expect(isRealImageUrl('https://cdn/avatar_default.png')).toBe(false);

    const company = companyConverter.fromFirestore(
      mockSnap('pub_1', { name: 'Sóng Records', logo_url: 'https://cdn/pub-logo.jpg' })
    );
    expect(company.logoUrl).toBe('https://cdn/pub-logo.jpg');

    const companyPlaceholder = companyConverter.fromFirestore(
      mockSnap('pub_2', { name: 'Demo', logo_url: '/assets/logo.png' })
    );
    expect(companyPlaceholder.logoUrl).toBeNull();
  });

  it('parses all 3 real song_audio_tiers document shapes including Android normal_url/high_url/lossless_url', () => {
    expect(
      parseAudioTierDoc('dHRFEReXWFPsXh29uml9', {
        song_id: 'dHRFEReXWFPsXh29uml9',
        normal_url: 'https://cdn/normal.mp3',
        high_url: 'https://cdn/high.mp3',
        lossless_url: 'https://cdn/lossless.flac',
      })
    ).toEqual({
      songId: 'dHRFEReXWFPsXh29uml9',
      normal: 'https://cdn/normal.mp3',
      high: 'https://cdn/high.mp3',
      lossless: 'https://cdn/lossless.flac',
    });

    expect(
      parseAudioTierDoc('song_x__lossless', {
        song_id: 'song_x',
        quality_tier: 'lossless',
        audio_url: 'https://cdn/x.flac',
      })
    ).toEqual({
      songId: 'song_x',
      lossless: 'https://cdn/x.flac',
    });

    expect(
      parseAudioTierDoc('song_y', {
        normal: 'https://cdn/y128.mp3',
        high: { audio_url: 'https://cdn/y320.mp3' },
      })
    ).toEqual({
      songId: 'song_y',
      normal: 'https://cdn/y128.mp3',
      high: 'https://cdn/y320.mp3',
    });
  });

  it('resolves and serializes tier_policies with 15s default and snake_case DB edits', () => {
    const fallback = resolveTierPlansFromDocs([]);
    expect(fallback[0].preview).toBe(15);

    const fromDb = resolveTierPlansFromDocs([
      { id: 'free', data: { preview_seconds: 35, daily_skip_limit: 8, daily_ai_playlist_limit: 3 } },
      { id: 'premium', data: { daily_ai_playlist_limit: 80 } },
    ]);
    expect(fromDb[0].preview).toBe(35);
    expect(fromDb[1]).toMatchObject({ skip: 8, ai: 3 });
    expect(fromDb[2]).toMatchObject({ ai: 80 });

    const fromGuestDoc = resolveTierPlansFromDocs([
      { id: 'guest', data: { preview_seconds: 60 } },
      { id: 'free', data: { daily_skip_limit: 6, daily_ai_playlist_limit: 2 } },
    ]);
    expect(fromGuestDoc[0].preview).toBe(60);

    const payloads = buildTierPolicyDocs(fromDb);
    expect(payloads.free.preview_seconds).toBe(35);
    expect(findBannedCamelCaseKeys(payloads.free)).toEqual([]);
    expect(findBannedCamelCaseKeys(payloads.premium)).toEqual([]);
  });

  it('allows only public publisher/curated playlists and excludes personal user playlists', () => {
    const companies = [
      { id: 'pub_active', name: 'Sóng Records', rep: 'A', active: true, representativeUid: 'rep_uid_1' },
      { id: 'pub_suspended', name: 'Hãng Bị Khóa', rep: 'B', active: false, representativeUid: 'rep_uid_2' },
    ];

    const userPublic = mapPlaylistDoc('pl_user', {
      name: 'Playlist cá nhân công khai',
      owner_id: 'listener_uid_1',
      category: 'user',
      is_public: true,
    }).editorial;
    expect(isPublicPublisherPlaylist(userPublic, companies)).toBe(false);

    const publisherById = mapPlaylistDoc('pl_pub_1', {
      name: 'Tuyển tập Sóng Records',
      publisher_id: 'pub_active',
      category: 'user',
      is_public: true,
    }).editorial;
    expect(isPublicPublisherPlaylist(publisherById, companies)).toBe(true);

    const publisherByRepUid = mapPlaylistDoc('pl_pub_2', {
      name: 'Playlist đại diện NPH',
      owner_id: 'rep_uid_1',
      category: 'user',
      is_public: true,
    }).editorial;
    expect(isPublicPublisherPlaylist(publisherByRepUid, companies)).toBe(true);

    const suspendedPublisher = mapPlaylistDoc('pl_pub_suspended', {
      name: 'NPH Tạm đình chỉ',
      publisher_id: 'pub_suspended',
      is_public: true,
    }).editorial;
    expect(isPublicPublisherPlaylist(suspendedPublisher, companies)).toBe(false);

    const privatePublisher = mapPlaylistDoc('pl_pub_priv', {
      name: 'Playlist NPH riêng tư',
      publisher_id: 'pub_active',
      is_public: false,
    }).editorial;
    expect(isPublicPublisherPlaylist(privatePublisher, companies)).toBe(false);

    const editorialSystem = mapPlaylistDoc('pl_sys', {
      name: 'Top Việt Chọn Lọc',
      owner_id: 'system',
      category: 'editorial',
      is_public: true,
    }).editorial;
    expect(isPublicPublisherPlaylist(editorialSystem, companies)).toBe(true);
  });
});
