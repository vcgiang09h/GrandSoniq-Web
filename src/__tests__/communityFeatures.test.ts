import { describe, expect, it } from 'vitest';
import { COLLECTIONS, findBannedCamelCaseKeys } from '@/lib/repositories/converters';
import { matchTracksForFilter, parseAiPlaylistPrompt } from '@/features/ai/aiMatcher';
import { generateLiveJamCode, isLiveJamCode, normalizeLiveJamCode } from '@/features/social/liveJamCode';
import type { Artist, Track } from '@/lib/types';

describe('community Firestore wiring & helpers', () => {
  it('registers all extended collections matching firestore.rules', () => {
    expect(COLLECTIONS.userDailyUsage).toBe('user_daily_usage');
    expect(COLLECTIONS.userRecentPlays).toBe('user_recent_plays');
    expect(COLLECTIONS.userFollowingUsers).toBe('user_following_users');
    expect(COLLECTIONS.userFollowingArtists).toBe('user_following_artists');
    expect(COLLECTIONS.userFollowingPublishers).toBe('user_following_publishers');
    expect(COLLECTIONS.profileVisibility).toBe('profile_visibility');
    expect(COLLECTIONS.roomMembers).toBe('room_members');
    expect(COLLECTIONS.roomQueue).toBe('room_queue');
    expect(COLLECTIONS.blends).toBe('blends');
    expect(COLLECTIONS.comments).toBe('comments');
    expect(COLLECTIONS.orders).toBe('payment_orders');
    expect(COLLECTIONS.subscriptions).toBe('subscriptions');
  });

  it('keeps community write payloads strictly snake_case', () => {
    const samplePayloads = [
      { user_id: 'u1', date_key: '2026-12-29', skips_used: 0, ai_playlists_used: 1 },
      { follower_uid: 'u1', target_uid: 'u2', created_at: 1 },
      { user_id: 'u1', artist_id: 'a1', created_at: 1 },
      { user_id: 'u1', publisher_id: 'p1', created_at: 1 },
      { member_ids: ['u1', 'u2'], match_percent: 84, blended_song_ids: ['s1'], date_key: '2026-12-29' },
      { target_id: 's1', target_type: 'song', user_id: 'u1', song_position_ms: 12000, moderation_status: 'approved' },
      { show_playlists: true, show_recent_artists: true, show_recent_songs: true, show_follow_lists: true },
    ];
    for (const payload of samplePayloads) {
      expect(findBannedCamelCaseKeys(payload)).toEqual([]);
    }
  });

  it('normalizes and generates 6-digit Live Jam room codes like Android', () => {
    const code = generateLiveJamCode('Đức Anh', 'room-seed-1');
    expect(code.startsWith('D')).toBe(true);
    expect(isLiveJamCode(code)).toBe(true);
    expect(normalizeLiveJamCode(`grandsoniq://livejam/${code.toLowerCase()}`)).toBe(code);
    expect(normalizeLiveJamCode('t482 913')).toBe('T482913');
    expect(normalizeLiveJamCode('T-482913')).toBe('T482913');
  });

  it('parses Vietnamese AI playlist prompt with exclusions and matches approved songs', () => {
    const artists: Artist[] = [{ id: 'a1', name: 'Sơn Tùng', photo: 0, bio: '', verified: true }];
    const tracks: Track[] = [
      { id: 't1', name: 'Mưa đêm', artist: 'a1', art: 0, publisher: 'p1', plays: 5000, genre: 'Ballad', kind: 'Bài hát', songs: [], status: 'approved', created: 1 },
      { id: 't2', name: 'Club Night', artist: 'a2', art: 1, publisher: 'p1', plays: 9000, genre: 'EDM', kind: 'Bài hát', songs: [], status: 'approved', created: 2 },
    ];
    const filter = parseAiPlaylistPrompt('Nhạc ballad buồn nghe đêm, không EDM, 5 bài', artists);
    expect(filter.includeGenres).toContain('Ballad');
    expect(filter.excludeGenres).toContain('EDM');
    expect(filter.targetCount).toBe(5);
    const matched = matchTracksForFilter(filter, tracks, () => 'Sơn Tùng');
    expect(matched.map((m) => m.track.id)).toEqual(['t1']);
  });
});
