import { useMemo } from 'react';
import { useAuth } from '@/auth/useAuth';
import { checkPerm } from '@/auth/permissions';
import { InitialAvatar } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, SectionBlock, StatusTag, TierPill } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import { num } from '@/lib/format';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';

/**
 * Trang chi tiết Nhà phát hành dạng full-page (tuyệt đối KHÔNG dùng modal).
 */
export function PublisherDetailPage({
  publisherId,
  onBack,
  onOpenDetail,
}: {
  publisherId: string;
  onBack: () => void;
  onOpenDetail: (target: DetailTarget) => void;
}) {
  const { role, activePublisherId, navigate, openAccessModal } = useAuth();
  const { data, toggleFollowPublisher } = useDemoStore();
  const socialPerm = checkPerm('SOCIAL_INTERACT', role, data.plans);
  const isSelfPublisher = role === 'publisher' && publisherId === activePublisherId;
  const company = data.companies.find((c) => c.id === publisherId);
  const isFollowing = (data.followingPublisherIds ?? []).includes(publisherId);

  const pubTracks = useMemo(
    () =>
      data.tracks
        .filter((t) => t.publisher === publisherId && t.status === 'approved')
        .sort((a, b) => b.plays - a.plays),
    [data.tracks, publisherId]
  );

  const roster = useMemo(() => {
    const artistIds = Array.from(new Set(pubTracks.map((t) => t.artist).filter(Boolean)));
    return artistIds
      .map((aid) => {
        const artist = data.artists.find((a) => a.id === aid);
        if (!artist) return null;
        const aTracks = pubTracks.filter((t) => t.artist === aid);
        return {
          artist,
          trackCount: aTracks.length,
          plays: aTracks.reduce((sum, t) => sum + (Number(t.plays) || 0), 0),
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.trackCount - a.trackCount || b.plays - a.plays);
  }, [data.artists, pubTracks]);

  if (!company) {
    return (
      <div className="detail-page">
        <button type="button" className="btn small detail-back-btn" onClick={onBack}>
          <Icon name="arrow" />
          Quay lại
        </button>
        <EmptyState message="Không tìm thấy nhà phát hành này." />
      </div>
    );
  }

  const totalPlays = pubTracks.reduce((sum, t) => sum + (Number(t.plays) || 0), 0);
  const songsOnly = pubTracks.filter((t) => t.kind === 'Bài hát');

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
          <InitialAvatar name={company.name} src={company.logoUrl} size={116} />
        </div>
        <div className="dp-hero-copy">
          <div className="track-hero-pills">
            <TierPill tone="lime">NHÀ PHÁT HÀNH</TierPill>
            <StatusTag code={company.active ? 'active' : 'locked'} />
            {company.verified ? (
              <TierPill tone="lime">
                <Icon name="check" /> Đã xác minh
              </TierPill>
            ) : null}
          </div>
          <h1>{company.name}</h1>
          {company.rep && company.rep !== 'Chưa cập nhật' ? (
            <p className="sub">Người đại diện: {company.rep}</p>
          ) : null}
          <div className="dp-hero-actions">
            {isSelfPublisher ? (
              <button type="button" className="btn primary" onClick={() => navigate('company')}>
                <Icon name="edit" />
                Thông tin đơn vị
              </button>
            ) : socialPerm.ok ? (
              <button
                type="button"
                className={`btn ${isFollowing ? '' : 'primary'}`}
                aria-pressed={isFollowing}
                onClick={() => toggleFollowPublisher(company.id, role, activePublisherId)}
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
          </div>
        </div>
      </section>

      <div className="track-kpi-strip" style={{ marginTop: 18 }}>
        <div className="track-kpi-item">
          <small>Bản phát hành</small>
          <strong>{num(pubTracks.length)}</strong>
        </div>
        <div className="track-kpi-item">
          <small>Nghệ sĩ trực thuộc</small>
          <strong>{num(roster.length)}</strong>
        </div>
        <div className="track-kpi-item">
          <small>Tổng lượt nghe</small>
          <strong>{num(totalPlays)}</strong>
        </div>
      </div>

      {roster.length ? (
        <SectionBlock title="Nghệ sĩ trực thuộc" count={roster.length}>
          <div className="pub-roster-grid">
            {roster.map(({ artist, trackCount, plays }) => (
              <button
                key={artist.id}
                type="button"
                className="pub-artist-card"
                onClick={() => onOpenDetail({ type: 'artist', id: artist.id })}
              >
                <div className="pub-artist-avatar">
                  <InitialAvatar name={artist.name} src={artist.cover} size={96} />
                </div>
                <div className="pub-artist-name-row">
                  <h3 className="cut">{artist.name}</h3>
                  {artist.verified ? (
                    <span className="pub-verified-dot" title="Nghệ sĩ đã xác minh">
                      <Icon name="check" />
                    </span>
                  ) : null}
                </div>
                <small className="sub">
                  {trackCount} tác phẩm{plays > 0 ? ` · ${num(plays)} lượt` : ''}
                </small>
              </button>
            ))}
          </div>
        </SectionBlock>
      ) : null}

      <SectionBlock title="Danh mục bài hát đã phát hành" count={songsOnly.length}>
        <TrackListTable
          tracks={songsOnly}
          onInspectTrack={(sid) => onOpenDetail({ type: 'song', id: sid })}
          emptyMessage="Chưa có bài hát nào được phát hành."
        />
      </SectionBlock>
    </div>
  );
}
