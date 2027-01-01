import { useMemo } from 'react';
import { canModerateRole } from '@/auth/permissions';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, SectionBlock, TierPill } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import type { DetailTarget } from '@/features/detail/types';
import { formatTime, norm, num } from '@/lib/format';
import { filterTracksForGenre, resolveGenreCatalog, resolveGenreEntry } from '@/lib/genres';
import { isPlayable } from '@/lib/trend';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';

/**
 * Trang chi tiết Thể loại dạng full-page:
 * hiển thị Hero banner của thể loại cùng toàn bộ danh sách bài hát thuộc thể loại đó.
 */
export function GenreDetailPage({
  genreId,
  genreName,
  onBack,
  onOpenDetail,
}: {
  genreId: string;
  genreName?: string;
  onBack: () => void;
  onOpenDetail: (target: DetailTarget) => void;
}) {
  const { role } = useAuth();
  const { data } = useDemoStore();
  const { currentSongId, playerPlaying, playTrack } = useAudio();

  const includeUnapproved = canModerateRole(role);
  const resolved = useMemo(
    () => resolveGenreEntry(data.genres, { id: genreId, name: genreName }),
    [data.genres, genreId, genreName]
  );

  const songs = useMemo(
    () => filterTracksForGenre(data.tracks, resolved, { includeUnapproved }),
    [data.tracks, includeUnapproved, resolved]
  );

  const catalogEntry = useMemo(() => {
    const all = resolveGenreCatalog(data.genres, data.tracks, data.artists, { includeUnapproved });
    return all.find(
      (item) => norm(item.id) === norm(resolved.id) || norm(item.name) === norm(resolved.name)
    );
  }, [data.artists, data.genres, data.tracks, includeUnapproved, resolved.id, resolved.name]);

  const totalDuration = songs.reduce((sum, t) => sum + (t.duration || 0), 0);
  const totalPlays = songs.reduce((sum, t) => sum + (Number(t.plays) || 0), 0);
  const firstPlayable = songs.find((t) => isPlayable(t));
  const isPlayingHere = songs.some((t) => t.id === currentSongId && playerPlaying);
  const heroArt = catalogEntry?.coverArtwork ?? {
    art: songs[0]?.art ?? 0,
    cover: songs[0]?.cover ?? null,
    name: resolved.name,
  };

  return (
    <div className="detail-page">
      <div className="detail-top-bar">
        <button type="button" className="btn small detail-back-btn" onClick={onBack}>
          <Icon name="arrow" />
          Quay lại
        </button>
      </div>

      <section className="dp-hero">
        <div className="dp-hero-art round">
          <Artwork item={heroArt} />
        </div>
        <div className="dp-hero-copy">
          <div className="track-hero-pills">
            <TierPill tone="lime">THỂ LOẠI</TierPill>
            <TierPill>{songs.length} bài hát</TierPill>
          </div>
          <h1>{resolved.name}</h1>
          <p className="sub">
            {songs.length} bài hát
            {totalDuration > 0 ? ` · ${formatTime(totalDuration)}` : ''}
            {totalPlays > 0 ? ` · ${num(totalPlays)} lượt nghe` : ''}
          </p>
          <div className="dp-hero-actions">
            {firstPlayable ? (
              <button
                type="button"
                className="btn primary dp-play-cta"
                onClick={() => void playTrack(firstPlayable.id, role)}
              >
                <Icon name={isPlayingHere ? 'pause' : 'play'} />
                {isPlayingHere ? 'Tạm dừng' : 'Phát tất cả'}
              </button>
            ) : null}
          </div>
        </div>
      </section>

      <SectionBlock title={`Bài hát thuộc thể loại ${resolved.name}`} count={songs.length}>
        {songs.length ? (
          <TrackListTable
            tracks={songs}
            onInspectTrack={(sid) => onOpenDetail({ type: 'song', id: sid })}
            onBrowseGenre={(track) =>
              onOpenDetail({ type: 'genre', id: track.genreId || track.genre, name: track.genre })
            }
          />
        ) : (
          <EmptyState message={`Chưa có bài hát thuộc thể loại ${resolved.name}.`} />
        )}
      </SectionBlock>
    </div>
  );
}
