import { describe, expect, it } from 'vitest';
import { formatTime, getInitials, matchText, norm, num } from '@/lib/format';
import { sampleWave } from '@/lib/mediaDb';
import { createEmptyState } from '@/lib/repositories/localRepository';
import { computeTrendData } from '@/lib/trend';
import type { Track } from '@/lib/types';

const SAMPLE_TRACKS: Track[] = [
  {
    id: 't1',
    name: 'Test Track 1',
    artist: 'a1',
    art: 0,
    publisher: 'p1',
    plays: 12000,
    genre: 'V-Pop',
    kind: 'Bài hát',
    songs: [],
    status: 'approved',
    created: 1700000000000,
  },
  {
    id: 't2',
    name: 'Test Track 2',
    artist: 'a2',
    art: 1,
    publisher: 'p1',
    plays: 8000,
    genre: 'Ballad',
    kind: 'Bài hát',
    songs: [],
    status: 'approved',
    created: 1700000000000,
  },
];

describe('format helpers', () => {
  it('normalizes Vietnamese diacritics and đ accurately', () => {
    expect(norm('Sơn Tùng M-TP')).toBe('son tung m-tp');
    expect(norm('Đen Vâu · Đi Đu Đưa Đi')).toBe('den vau · di du dua di');
  });

  it('formats durations, numbers and initials', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(24)).toBe('0:24');
    expect(formatTime(125)).toBe('2:05');
    expect(num(2491858)).toContain('2');
    expect(getInitials('Sơn Tùng M-TP')).toBe('ST');
    expect(getInitials('')).toBe('A');
    expect(matchText('son tung', 'Sơn Tùng M-TP', 'V-Pop')).toBe(true);
    expect(matchText('rock', 'Sơn Tùng M-TP', 'V-Pop')).toBe(false);
  });
});

describe('media & demo data integrity', () => {
  it('synthesizes a valid PCM WAV blob with expected size', () => {
    const blob = sampleWave(44, 2);
    expect(blob.type).toBe('audio/wav');
    // 44-byte WAV header + 16000 Hz * 2s * 2 bytes/sample = 64044 bytes
    expect(blob.size).toBe(44 + 16000 * 2 * 2);
  });

  it('initializes empty runtime state without auto-generated demo data', () => {
    const empty = createEmptyState();
    expect(empty.artists).toEqual([]);
    expect(empty.companies).toEqual([]);
    expect(empty.tracks).toEqual([]);
    expect(empty.users).toEqual([]);
    expect(empty.favorites).toEqual([]);
    expect(empty.followingArtistIds).toEqual([]);
    expect(empty.followingPublisherIds).toEqual([]);
    expect(empty.followingUserIds).toEqual([]);
    expect(empty.followerUserIds).toEqual([]);
  });

  it('computes deterministic daily stream trend slices for 7, 28, and 90 days', () => {
    for (const days of [7, 28, 90] as const) {
      const { values, sum } = computeTrendData(SAMPLE_TRACKS, days);
      expect(values).toHaveLength(days);
      expect(sum).toBeGreaterThan(0);
    }
  });
});
