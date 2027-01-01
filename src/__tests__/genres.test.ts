import { describe, expect, it } from 'vitest';
import {
  filterTracksForGenre,
  genreSelectionKey,
  parseGenreSelectionKey,
  resolveGenreCatalog,
  resolveGenreEntry,
  toGenreDetailTarget,
  trackMatchesGenre,
} from '@/lib/genres';
import type { Artist, Genre, Track } from '@/lib/types';

const GENRES: Genre[] = [
  { id: 'ballad', name: 'Ballad' },
  { id: 'rap', name: 'Rap / Hip-Hop' },
  { id: 'vpop', name: 'V-Pop' },
];

const ARTISTS: Artist[] = [
  {
    id: 'a1',
    name: 'Artist One',
    photo: 0,
    bio: '',
    verified: true,
    cover: 'https://cdn.example.com/a1.webp',
  },
];

const TRACKS: Track[] = [
  {
    id: 's1',
    name: 'Nàng Thơ',
    artist: 'a1',
    art: 0,
    publisher: 'p1',
    plays: 5000,
    genreId: 'ballad',
    genre: 'Ballad',
    kind: 'Bài hát',
    songs: [],
    status: 'approved',
    created: 100,
    cover: 'https://cdn.example.com/s1.webp',
  },
  {
    id: 's2',
    name: 'Chiều Tím',
    artist: 'a1',
    art: 1,
    publisher: 'p1',
    plays: 9000,
    genreId: 'ballad',
    genre: 'Ballad',
    kind: 'Bài hát',
    songs: [],
    status: 'pending',
    created: 200,
  },
  {
    id: 's3',
    name: 'Đông Ấm',
    artist: 'a1',
    art: 2,
    publisher: 'p1',
    plays: 7500,
    genre: 'ballad',
    kind: 'Bài hát',
    songs: [],
    status: 'approved',
    created: 150,
    cover: null,
  },
  {
    id: 's4',
    name: 'Flow Night',
    artist: 'a2',
    art: 3,
    publisher: 'p1',
    plays: 4000,
    genreId: 'rap',
    genre: 'Rap / Hip-Hop',
    kind: 'Bài hát',
    songs: [],
    status: 'approved',
    created: 300,
    cover: 'https://cdn.example.com/s4.webp',
  },
  {
    id: 's5',
    name: 'Trữ Tình Quê',
    artist: 'a1',
    art: 4,
    publisher: 'p1',
    plays: 1200,
    genre: 'Trữ Tình',
    kind: 'Bài hát',
    songs: [],
    status: 'approved',
    created: 250,
  },
  {
    id: 'alb1',
    name: 'Album Ballad',
    artist: 'a1',
    art: 5,
    publisher: 'p1',
    plays: 10000,
    genreId: 'ballad',
    genre: 'Ballad',
    kind: 'Album',
    songs: ['s1'],
    status: 'approved',
    created: 50,
  },
];

describe('genre matching and resolution helpers', () => {
  it('matches tracks by genreId, genre name, or slug case-insensitively', () => {
    expect(trackMatchesGenre(TRACKS[0], { id: 'ballad' })).toBe(true);
    expect(trackMatchesGenre(TRACKS[2], { id: 'ballad', name: 'Ballad' })).toBe(true);
    expect(trackMatchesGenre(TRACKS[3], { name: 'Rap / Hip-Hop' })).toBe(true);
    expect(trackMatchesGenre(TRACKS[3], { id: 'rap' })).toBe(true);
    expect(trackMatchesGenre(TRACKS[0], { id: 'vpop', name: 'V-Pop' })).toBe(false);
  });

  it('filters songs for a genre respecting approval visibility and play-count order', () => {
    const publicBallad = filterTracksForGenre(TRACKS, { id: 'ballad', name: 'Ballad' });
    expect(publicBallad.map((t) => t.id)).toEqual(['s3', 's1']);

    const staffBallad = filterTracksForGenre(
      TRACKS,
      { id: 'ballad', name: 'Ballad' },
      { includeUnapproved: true }
    );
    expect(staffBallad.map((t) => t.id)).toEqual(['s3', 's1', 's2']);
  });

  it('resolves canonical genres and selects representative circular artwork', () => {
    expect(resolveGenreEntry(GENRES, { name: 'Rap / Hip-Hop' })).toEqual({
      id: 'rap',
      name: 'Rap / Hip-Hop',
    });

    const catalog = resolveGenreCatalog(GENRES, TRACKS, ARTISTS);
    expect(catalog.map((g) => g.name)).toEqual([
      'Ballad',
      'Rap / Hip-Hop',
      'V-Pop',
      'Trữ Tình',
    ]);
    const ballad = catalog.find((g) => g.id === 'ballad');
    expect(ballad?.tracks.map((t) => t.id)).toEqual(['s3', 's1']);
    expect(ballad?.coverArtwork.cover).toBe('https://cdn.example.com/s1.webp');

    const truTinh = catalog.find((g) => g.name === 'Trữ Tình');
    expect(truTinh?.coverArtwork.cover).toBe('https://cdn.example.com/a1.webp');
  });

  it('encodes and parses intro selection keys and console DetailTarget safely', () => {
    const key = genreSelectionKey({ id: 'rap', name: 'Rap / Hip-Hop' });
    expect(key).toBe('genre/rap');
    expect(parseGenreSelectionKey(genreSelectionKey({ name: 'Rap / Hip-Hop' }).split('/')[1])).toBe(
      'Rap / Hip-Hop'
    );
    expect(toGenreDetailTarget({ name: 'Trữ Tình' })).toEqual({
      type: 'genre',
      id: 'tru_tinh',
      name: 'Trữ Tình',
    });
  });
});
