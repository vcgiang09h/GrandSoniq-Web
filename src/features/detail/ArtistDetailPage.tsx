import { useMemo } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary, checkPerm } from '@/auth/permissions';
import { Artwork, InitialAvatar } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, SectionBlock, TierPill } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import { num } from '@/lib/format';
import { isPlayable } from '@/lib/trend';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';

/**
 * Trang chi tiết Nghệ sĩ dạng full-page (tuyệt đối KHÔNG dùng modal).
 */
export function ArtistDetailPage({
  artistId,
  onBack,
  onOpenDetail,
}: {
  artistId: string;
  onBack: () => void;
  onOpenDetail: (target: DetailTarget) => void;
}) {
  const { role, activeArtistId, navigate, openAccessModal } = useAuth();
  const { data, toggleFollowArtist } = useDemoStore();
  const { currentSongId, playerPlaying, playTrack } = useAudio();
  const s = accessSummary(role);
  const socialPerm = checkPerm('SOCIAL_INTERACT', role, data.plans);
  const isSelfArtist = role === 'artist' && artistId === activeArtistId;
  const canPlay = !s.isLocked;

  const artist = data.artists.find((a) => a.id === artistId);
  const isFollowing = (data.followingArtistIds ?? []).includes(artistId);

  const artistSongs = useMemo(
    () =>
      data.tracks
        .filter((t) => t.artist === artistId && t.kind === 'Bài hát' && t.status === 'approved')
        .sort((a, b) => b.plays - a.plays),
    [artistId, data.tracks]
  );

  const artistAlbums = useMemo(
    () =>
      data.tracks.filter(
        (t) => t.artist === artistId && t.kind === 'Album' && t.status === 'approved'
      ),
    [artistId, data.tracks]
  );

  const linkedPublishers = useMemo(() => {
    const pubIds = Array.from(new Set(artistSongs.map((t) => t.publisher).filter(Boolean)));
    return pubIds
      .map((pid) => data.companies.find((c) => c.id === pid))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));
  }, [artistSongs, data.companies]);

  if (!artist) {
    return (
      <div className="detail-page">
        <button type="button" className="btn small detail-back-btn" onClick={onBack}>
          <Icon name="arrow" />
          Quay lại
        </button>
        <EmptyState message="Không tìm thấy hồ sơ nghệ sĩ này." />
      </div>
    );
  }

  const totalPlays = artistSongs.reduce((sum, t) => sum + (Number(t.plays) || 0), 0);
  const firstPlayable = artistSongs.find((t) => isPlayable(t));
  const isPlayingHere = artistSongs.some((t) => t.id === currentSongId && playerPlaying);

  return (
    <div className="detail-page">
      <div className="detail-top-bar">
        <button type="button" className="btn small detail-back-btn" onClick={onBack}>
          <Icon name="arrow" />
          Quay lại
        </button>
      </div>

      <section className="dp-hero">
        <div className="pub-hero-avatar">
          <InitialAvatar name={artist.name} src={artist.cover} size={136} />
        </div>
        <div className="dp-hero-copy">
          <div className="track-hero-pills">
            <TierPill tone="lime">NGHỆ SĨ</TierPill>
            {artist.verified ? (
              <TierPill tone="lime">
                <Icon name="check" /> Đã xác minh
              </TierPill>
            ) : (
              <TierPill>Chưa xác minh</TierPill>
            )}
          </div>
          <h1>{artist.name}</h1>
          {artist.bio ? <p className="sub">{artist.bio}</p> : null}
          <div className="dp-hero-actions">
            {canPlay && firstPlayable ? (
              <button
                type="button"
                className="btn primary dp-play-cta"
                onClick={() => void playTrack(firstPlayable.id, role)}
              >
                <Icon name={isPlayingHere ? 'pause' : 'play'} />
                {isPlayingHere ? 'Tạm dừng' : 'Phát nhạc'}
              </button>
            ) : null}
            {isSelfArtist ? (
              <button type="button" className="btn" onClick={() => navigate('profile')}>
                <Icon name="edit" />
                Hồ sơ của tôi
              </button>
            ) : socialPerm.ok ? (
              <button
                type="button"
                className={`btn ${isFollowing ? '' : canPlay && firstPlayable ? '' : 'primary'}`}
                aria-pressed={isFollowing}
                onClick={() => toggleFollowArtist(artist.id, role, activeArtistId)}
              >
                <Icon name={isFollowing ? 'check' : 'plus'} />
                {isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
              </button>
            ) : role === 'guest' ? (
              <button type="button" className="btn" onClick={() => openAccessModal()}>
                <Icon name="plus" />
                Đăng nhập để theo dõi
              </button>
            ) : null}
            {linkedPublishers.map((pub) => (
              <button
                key={pub.id}
                type="button"
                className="btn"
                onClick={() => onOpenDetail({ type: 'publisher', id: pub.id })}
              >
                <Icon name="box" />
                {pub.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="track-kpi-strip" style={{ marginTop: 18 }}>
        <div className="track-kpi-item">
          <small>Bài hát đã duyệt</small>
          <strong>{num(artistSongs.length)}</strong>
        </div>
        <div className="track-kpi-item">
          <small>Album</small>
          <strong>{num(artistAlbums.length)}</strong>
        </div>
        <div className="track-kpi-item">
          <small>Tổng lượt nghe</small>
          <strong>{num(totalPlays)}</strong>
        </div>
      </div>

      <SectionBlock title="Bài hát nổi bật" count={artistSongs.length}>
        <TrackListTable
          tracks={artistSongs}
          onInspectTrack={(sid) => onOpenDetail({ type: 'song', id: sid })}
          emptyMessage="Nghệ sĩ chưa có bài hát nào được phát hành."
        />
      </SectionBlock>

      {artistAlbums.length ? (
        <SectionBlock title="Album" count={artistAlbums.length}>
          <div className="nct-release-grid">
            {artistAlbums.map((al) => (
              <article key={al.id} className="nct-release-card">
                <button
                  type="button"
                  className="nct-release-art"
                  onClick={() => onOpenDetail({ type: 'album', id: al.id })}
                >
                  <Artwork item={al} />
                </button>
                <button
                  type="button"
                  className="nct-release-title cut"
                  onClick={() => onOpenDetail({ type: 'album', id: al.id })}
                >
                  {al.name}
                </button>
                <small className="sub">{al.songs.length} bài hát</small>
              </article>
            ))}
          </div>
        </SectionBlock>
      ) : null}
    </div>
  );
}
