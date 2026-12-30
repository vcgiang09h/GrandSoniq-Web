import type { ArtworkSource } from '@/components/Artwork';
import { norm } from '@/lib/format';
import { isRealImageUrl } from '@/lib/repositories/converters';
import { normalizeGenreSlug } from '@/lib/trend';
import type { Artist, Genre, Track } from '@/lib/types';

export interface GenreTargetInput {
  id?: string;
  name?: string;
}

export interface GenreCatalogEntry {
  id: string;
  name: string;
  tracks: Track[];
  coverArtwork: ArtworkSource;
}

export function trackMatchesGenre(track: Track, target: GenreTargetInput): boolean {
  const targetId = target.id?.trim() || '';
  const targetName = target.name?.trim() || '';
  const targetNormId = targetId ? norm(targetId) : '';
  const targetNormName = targetName ? norm(targetName) : '';
  const targetSlug = normalizeGenreSlug(targetName || targetId);

  const trackGenreId = track.genreId?.trim() || '';
  const trackGenreName = track.genre?.trim() || '';
  const trackNormId = trackGenreId ? norm(trackGenreId) : '';
  const trackNormName = trackGenreName ? norm(trackGenreName) : '';
  const trackSlug = normalizeGenreSlug(trackGenreId || trackGenreName);

  if (targetNormId && trackNormId && targetNormId === trackNormId) return true;
  if (targetNormId && trackNormName && targetNormId === trackNormName) return true;
  if (targetNormName && trackNormName && targetNormName === trackNormName) return true;
  if (targetNormName && trackNormId && targetNormName === trackNormId) return true;
  if (targetSlug && trackSlug && targetSlug === trackSlug) return true;
  return false;
}

export function resolveGenreEntry(
  genres: Genre[],
  target: GenreTargetInput
): { id: string; name: string } {
  const rawId = target.id?.trim() || '';
  const rawName = target.name?.trim() || '';
  const targetNormId = rawId ? norm(rawId) : '';
  const targetNormName = rawName ? norm(rawName) : '';
  const targetSlug = normalizeGenreSlug(rawName || rawId);

  const matched = genres.find((g) => {
    const gIdNorm = norm(g.id);
    const gNameNorm = norm(g.name);
    const gSlug = normalizeGenreSlug(g.name || g.id);
    if (targetNormId && (gIdNorm === targetNormId || gNameNorm === targetNormId)) return true;
    if (targetNormName && (gNameNorm === targetNormName || gIdNorm === targetNormName)) return true;
    return Boolean(targetSlug && gSlug === targetSlug);
  });

  if (matched) return { id: matched.id, name: matched.name };

  const fallbackName = rawName || rawId || 'Khác';
  const fallbackId = rawId || normalizeGenreSlug(fallbackName) || 'other';
  return { id: fallbackId, name: fallbackName };
}

export function filterTracksForGenre(
  tracks: Track[],
  target: GenreTargetInput,
  options?: { includeUnapproved?: boolean }
): Track[] {
  const includeUnapproved = Boolean(options?.includeUnapproved);
  return tracks
    .filter((t) => {
      if (t.kind !== 'Bài hát') return false;
      if (includeUnapproved) {
        if (t.status === 'removed') return false;
      } else if (t.status !== 'approved') {
        return false;
      }
      return trackMatchesGenre(t, target);
    })
    .sort((a, b) => {
      if (includeUnapproved && a.status !== b.status) {
        if (a.status === 'approved') return -1;
        if (b.status === 'approved') return 1;
      }
      return (Number(b.plays) || 0) - (Number(a.plays) || 0) || b.created - a.created;
    });
}

function pickRepresentativeArtwork(
  songs: Track[],
  artists: Artist[],
  fallbackIndex: number
): ArtworkSource {
  for (const s of songs) {
    if (s.cover && isRealImageUrl(s.cover)) {
      return { art: s.art, cover: s.cover, name: s.name };
    }
  }
  for (const s of songs) {
    const artistObj = s.artist ? artists.find((a) => a.id === s.artist) : undefined;
    if (artistObj?.cover && isRealImageUrl(artistObj.cover)) {
      return { art: s.art, cover: artistObj.cover, name: artistObj.name };
    }
  }
  const top = songs[0];
  return {
    art: top?.art ?? fallbackIndex % 10,
    cover: top?.cover ?? null,
    name: top?.name,
  };
}

export function resolveGenreCatalog(
  genres: Genre[],
  tracks: Track[],
  artists: Artist[] = [],
  options?: { includeUnapproved?: boolean }
): GenreCatalogEntry[] {
  const includeUnapproved = Boolean(options?.includeUnapproved);
  const seenKeys = new Set<string>();
  const baseGenres: Array<{ id: string; name: string }> = [];

  const registerSeen = (idVal?: string, nameVal?: string) => {
    for (const candidate of [idVal, nameVal]) {
      const trimmed = candidate?.trim();
      if (!trimmed) continue;
      seenKeys.add(norm(trimmed));
      const s = normalizeGenreSlug(trimmed);
      if (s) seenKeys.add(s);
    }
  };

  const isSeen = (idVal?: string, nameVal?: string): boolean => {
    for (const candidate of [idVal, nameVal]) {
      const trimmed = candidate?.trim();
      if (!trimmed) continue;
      if (seenKeys.has(norm(trimmed))) return true;
      const s = normalizeGenreSlug(trimmed);
      if (s && seenKeys.has(s)) return true;
    }
    return false;
  };

  for (const g of genres) {
    const name = g.name?.trim() || g.id;
    if (!name && !g.id) continue;
    if (isSeen(g.id, name)) continue;
    registerSeen(g.id, name);
    baseGenres.push({ id: g.id, name });
  }

  for (const t of tracks) {
    if (t.kind !== 'Bài hát') continue;
    if (includeUnapproved ? t.status === 'removed' : t.status !== 'approved') continue;
    const gName = t.genre?.trim();
    const gId = t.genreId?.trim();
    const label = gName || gId;
    if (!label) continue;
    if (isSeen(gId, gName)) continue;
    const slug = normalizeGenreSlug(gId || label) || norm(label);
    registerSeen(gId || slug, gName || label);
    baseGenres.push({ id: gId || slug, name: gName || label });
  }

  return baseGenres.map((g, idx) => {
    const matching = filterTracksForGenre(tracks, g, { includeUnapproved });
    return {
      id: g.id,
      name: g.name,
      tracks: matching,
      coverArtwork: pickRepresentativeArtwork(matching, artists, idx),
    };
  });
}

export function genreSelectionKey(target: GenreTargetInput): string {
  const raw = target.id?.trim() || target.name?.trim() || '';
  return `genre/${encodeURIComponent(raw)}`;
}

export function parseGenreSelectionKey(rawValue: string): string {
  try {
    return decodeURIComponent(rawValue);
  } catch {
    return rawValue;
  }
}

export function toGenreDetailTarget(target: GenreTargetInput): {
  type: 'genre';
  id: string;
  name?: string;
} {
  const id = target.id?.trim() || normalizeGenreSlug(target.name || '') || target.name?.trim() || 'other';
  const name = target.name?.trim();
  return name ? { type: 'genre', id, name } : { type: 'genre', id };
}
