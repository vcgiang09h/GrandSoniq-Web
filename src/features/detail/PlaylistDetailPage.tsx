import { useMemo } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, SectionBlock, TierPill } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import { formatTime } from '@/lib/format';
import { isPlayable } from '@/lib/trend';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';
import type { PlaylistAccess } from '@/lib/types';

const ACCESS_LABELS: Record<PlaylistAccess, string> = {
  public: 'Công khai',
  link: 'Chỉ người có liên kết',
  private: 'Riêng tư',
  collab: 'Cộng tác',
};

/**
 * Trang chi tiết Playlist dạng full-page (hỗ trợ cả playlist cá nhân & playlist biên tập).
 */
export function PlaylistDetailPage({
  playlistId,
  onBack,
  onOpenDetail,
}: {
  playlistId: string;
  onBack: () => void;
  onOpenDetail: (target: DetailTarget) => void;
}) {
  const { role } = useAuth();
  const { data } = useDemoStore();
  const { currentSongId, playerPlaying, playTrack } = useAudio();

  const personal = data.userPlaylists.find((p) => p.id === playlistId);
  const editorial = data.lists.find((l) => l.id === playlistId);
  const playlist = personal || editorial;

  const songs = useMemo(() => {
    const ids = personal?.songs ?? editorial?.songs ?? [];
    return ids
      .map((id) => data.tracks.find((t) => t.id === id))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
  }, [data.tracks, editorial?.songs, personal?.songs]);

  if (!playlist) {
    return (
      <div className="detail-page">
        <button type="button" className="btn small detail-back-btn" onClick={onBack}>
          <Icon name="arrow" />
          Quay lại
        </button>
        <EmptyState message="Không tìm thấy playlist này." />
      </div>
    );
  }

  const totalDuration = songs.reduce((sum, t) => sum + (t.duration || 0), 0);
  const firstPlayable = songs.find((t) => isPlayable(t));
  const isPlayingHere = songs.some((t) => t.id === currentSongId && playerPlaying);

  return (
    <div className="detail-page">
      <div className="detail-top-bar">
        <button type="button" className="btn small detail-back-btn" onClick={onBack}>
          <Icon name="arrow" />
          Quay lại
        </button>
      </div>

      <section className="dp-hero">
        <div className="dp-hero-art">
          <Artwork item={{ art: editorial?.art ?? 2, cover: editorial?.cover ?? songs[0]?.cover ?? null }} />
        </div>
        <div className="dp-hero-copy">
          <div className="track-hero-pills">
            <TierPill tone="lime">PLAYLIST</TierPill>
            <TierPill>
              {personal ? ACCESS_LABELS[personal.access] : editorial?.enabled ? 'Công khai' : 'Đang ẩn'}
            </TierPill>
          </div>
          <h1>{playlist.name}</h1>
          <p className="sub">
            {songs.length} bài hát{totalDuration > 0 ? ` · ${formatTime(totalDuration)}` : ''}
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

      <SectionBlock title="Danh sách bài hát" count={songs.length}>
        <TrackListTable
          tracks={songs}
          onInspectTrack={(sid) => onOpenDetail({ type: 'song', id: sid })}
          emptyMessage="Playlist này chưa có bài hát nào."
        />
      </SectionBlock>
    </div>
  );
}
