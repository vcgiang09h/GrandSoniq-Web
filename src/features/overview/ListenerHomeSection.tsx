import { useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary } from '@/auth/permissions';
import { Artwork, InitialAvatar } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, SectionBlock, TierPill } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import { num } from '@/lib/format';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';

const GENRE_ACCENTS = [
  'linear-gradient(135deg, #1b4d3e, #2a6f59)',
  'linear-gradient(135deg, #3c2a5d, #6842a1)',
  'linear-gradient(135deg, #5c2e2e, #8d4338)',
  'linear-gradient(135deg, #1e425f, #2d6c91)',
  'linear-gradient(135deg, #4b4720, #7c752b)',
  'linear-gradient(135deg, #4f2546, #82386c)',
];

/**
 * Trang chủ người nghe lấy cảm hứng từ bố cục Sections của NhacCuaTui.com:
 * 1. Hero Banner động (lấy từ home_banners thật hoặc bài hát #1)
 * 2. Gợi ý hôm nay (lưới quick-pick gọn)
 * 3. Top 5 Bảng Xếp Hạng Nhanh (NCT-style chart)
 * 4. Chủ đề & Thể loại (lọc live danh sách thịnh hành)
 * 5. Album & Single Mới Phát Hành
 * 6. Nghệ sĩ nổi bật (avatar tròn 96px)
 * 7. Đang thịnh hành (TrackListTable kiểu Spotify)
 */
export function ListenerHomeSection({
  onInspectTrack,
  onOpenDetail,
  onOpenFeedback,
}: {
  onInspectTrack: (trackId: string) => void;
  onOpenDetail?: (target: DetailTarget) => void;
  onOpenFeedback: () => void;
}) {
  const { role, navigate, openAccessModal } = useAuth();
  const { data, artistName, currentProfile, effectiveQualityLabel } = useDemoStore();
  const { currentSongId, playerPlaying, playTrack } = useAudio();

  const [bannerIdx, setBannerIdx] = useState(0);
  const [selectedGenre, setSelectedGenre] = useState('all');

  const s = accessSummary(role);
  const p = currentProfile(role);
  const quality = effectiveQualityLabel(role);

  const approvedSongs = useMemo(
    () => data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát'),
    [data.tracks]
  );

  const approvedAlbums = useMemo(
    () =>
      data.tracks
        .filter((t) => t.status === 'approved' && t.kind === 'Album')
        .sort((a, b) => b.created - a.created)
        .slice(0, 6),
    [data.tracks]
  );

  const topChart = useMemo(
    () => [...approvedSongs].sort((a, b) => b.plays - a.plays).slice(0, 5),
    [approvedSongs]
  );

  const newReleases = useMemo(
    () =>
      [...approvedSongs, ...approvedAlbums]
        .sort((a, b) => b.created - a.created)
        .slice(0, 6),
    [approvedAlbums, approvedSongs]
  );

  const quickPicks = useMemo(
    () => approvedSongs.slice(0, 6),
    [approvedSongs]
  );

  const featuredArtists = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of approvedSongs) {
      if (t.artist) counts.set(t.artist, (counts.get(t.artist) ?? 0) + (t.plays || 1));
    }
    return [...data.artists]
      .sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0))
      .slice(0, 8);
  }, [approvedSongs, data.artists]);

  const activeBanners = useMemo(
    () => data.banners.filter((b) => b.active),
    [data.banners]
  );

  const filteredSongs = useMemo(() => {
    if (selectedGenre === 'all') return approvedSongs;
    return approvedSongs.filter((t) => (t.genre || '').toLowerCase() === selectedGenre.toLowerCase());
  }, [approvedSongs, selectedGenre]);

  const heroTrack = topChart[0];
  const heroBanner = activeBanners.length > 0 ? activeBanners[bannerIdx % activeBanners.length] : null;
  const heroPlaying = heroTrack && currentSongId === heroTrack.id && playerPlaying;

  return (
    <div className="nct-home">
      {/* Compact Greeting Header */}
      <header className="nct-greeting">
        <div>
          <h1>{s.roleKey === 'guest' ? 'Khám phá âm nhạc' : `Xin chào, ${p.name}`}</h1>
          <div className="nct-greeting-pills">
            <TierPill tone={s.effectiveTier === 'premium' ? 'lime' : ''}>
              {s.roleKey === 'guest' ? 'Khách' : s.effectiveTier === 'premium' ? 'Premium' : 'Free'}
            </TierPill>
            <TierPill>{quality}</TierPill>
            {s.isExpired ? <TierPill tone="bad">Premium đã hết hạn</TierPill> : null}
          </div>
        </div>
        <div className="tools">
          {s.roleKey === 'guest' ? (
            <button type="button" className="btn primary" onClick={() => openAccessModal()}>
              Đăng nhập
            </button>
          ) : (
            <>
              <button type="button" className="btn" onClick={() => navigate('friends')}>
                <Icon name="people" />
                Bạn bè
              </button>
              <button type="button" className="btn" onClick={() => navigate('rooms')}>
                <Icon name="wave" />
                Live Jam
              </button>
              <button type="button" className="btn" onClick={onOpenFeedback}>
                Góp ý
              </button>
              {s.effectiveTier !== 'premium' ? (
                <button type="button" className="btn primary" onClick={() => navigate('premium')}>
                  <Icon name="crown" />
                  Nâng cấp
                </button>
              ) : null}
            </>
          )}
        </div>
      </header>

      {/* 1. Hero Banner + Top 5 Chart (NCT-style Split Spotlight) */}
      <section className="nct-hero-grid">
        <article className="nct-hero-banner">
          {heroTrack ? (
            <div className="nct-hero-art">
              <Artwork item={heroTrack} />
            </div>
          ) : null}
          <div className="nct-hero-copy">
            <TierPill tone="lime">
              {heroBanner ? 'NỔI BẬT HÔM NAY' : 'TOP 1 THỊNH HÀNH'}
            </TierPill>
            <h2>{heroBanner ? heroBanner.title : heroTrack?.name || 'GrandSoniq Music'}</h2>
            <p className="nct-hero-sub">
              {heroBanner?.subtitle ||
                (heroTrack
                  ? `${artistName(heroTrack)} · ${heroTrack.genre} · ${num(heroTrack.plays)} lượt nghe`
                  : 'Nghe nhạc chất lượng cao, khám phá bảng xếp hạng và phòng Live Jam.')}
            </p>
            <div className="tools" style={{ marginTop: 6 }}>
              {heroTrack ? (
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => void playTrack(heroTrack.id, role)}
                >
                  <Icon name={heroPlaying ? 'pause' : 'play'} />
                  {heroPlaying ? 'Tạm dừng' : 'Phát ngay'}
                </button>
              ) : null}
              {heroTrack ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() => onInspectTrack(heroTrack.id)}
                >
                  Chi tiết
                </button>
              ) : null}
            </div>
            {activeBanners.length > 1 ? (
              <div className="nct-dots" role="tablist" aria-label="Banner nổi bật">
                {activeBanners.map((b, i) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-label={b.title}
                    className={i === bannerIdx % activeBanners.length ? 'active' : ''}
                    onClick={() => setBannerIdx(i)}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </article>

        {/* NCT-style Quick Chart Top 5 */}
        <aside className="nct-chart-card">
          <div className="nct-chart-head">
            <div>
              <b>BXH Thịnh hành</b>
              <small className="sub">Top 5 nhiều lượt nghe nhất</small>
            </div>
            <button type="button" className="link" onClick={() => navigate('top')}>
              Tất cả
            </button>
          </div>
          {topChart.length ? (
            <div className="nct-chart-list">
              {topChart.map((t, i) => {
                const isPlaying = currentSongId === t.id && playerPlaying;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`nct-chart-row ${currentSongId === t.id ? 'active' : ''}`}
                    onClick={() => void playTrack(t.id, role)}
                  >
                    <span className={`nct-rank-num rank-${i + 1}`}>{i + 1}</span>
                    <Artwork item={t} />
                    <div className="grow">
                      <b className="cut">{t.name}</b>
                      <small className="sub cut">{artistName(t)}</small>
                    </div>
                    <span className="nct-chart-plays">{num(t.plays)}</span>
                    <span className="nct-play-dot">
                      <Icon name={isPlaying ? 'pause' : 'play'} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <EmptyState message="Chưa có dữ liệu BXH." />
          )}
        </aside>
      </section>

      {/* 2. Gợi ý hôm nay (Quick-Pick Grid) */}
      {quickPicks.length ? (
        <SectionBlock title="Gợi ý hôm nay">
          <div className="nct-quick-grid">
            {quickPicks.map((t) => {
              const isPlaying = currentSongId === t.id && playerPlaying;
              return (
                <article
                  key={t.id}
                  className={`nct-quick-card ${currentSongId === t.id ? 'active' : ''}`}
                >
                  <Artwork item={t} />
                  <button
                    type="button"
                    className="nct-quick-meta grow"
                    onClick={() => onInspectTrack(t.id)}
                  >
                    <b className="cut">{t.name}</b>
                    <small className="sub cut">{artistName(t)}</small>
                  </button>
                  <button
                    type="button"
                    className="nct-quick-play"
                    aria-label={isPlaying ? `Tạm dừng ${t.name}` : `Phát ${t.name}`}
                    onClick={() => void playTrack(t.id, role)}
                  >
                    <Icon name={isPlaying ? 'pause' : 'play'} />
                  </button>
                </article>
              );
            })}
          </div>
        </SectionBlock>
      ) : null}

      {/* 3. Chủ đề & Thể loại (Interactive Genre Tiles) */}
      {data.genres.length ? (
        <SectionBlock
          title="Chủ đề & Thể loại"
          action={
            selectedGenre !== 'all' ? (
              <button type="button" className="link" onClick={() => setSelectedGenre('all')}>
                Bỏ lọc
              </button>
            ) : undefined
          }
        >
          <div className="nct-genre-grid">
            {data.genres.slice(0, 6).map((g, i) => {
              const active = selectedGenre === g.name;
              return (
                <button
                  key={g.id}
                  type="button"
                  className={`nct-genre-tile ${active ? 'active' : ''}`}
                  style={{ background: GENRE_ACCENTS[i % GENRE_ACCENTS.length] }}
                  onClick={() => setSelectedGenre(active ? 'all' : g.name)}
                >
                  <b>{g.name}</b>
                  <small>{active ? 'Đang lọc' : 'Khám phá'}</small>
                </button>
              );
            })}
          </div>
        </SectionBlock>
      ) : null}

      {/* 4. Mới phát hành (Album & Single Grid) */}
      {newReleases.length ? (
        <SectionBlock
          title="Mới phát hành"
          action={
            <button type="button" className="link" onClick={() => navigate('top')}>
              Xem thêm
            </button>
          }
        >
          <div className="nct-release-grid">
            {newReleases.map((item) => {
              const isPlaying = currentSongId === item.id && playerPlaying;
              return (
                <article key={item.id} className="nct-release-card">
                  <div className="nct-release-art">
                    <Artwork item={item} />
                    {item.kind === 'Bài hát' ? (
                      <button
                        type="button"
                        className="nct-release-play"
                        aria-label={isPlaying ? `Tạm dừng ${item.name}` : `Phát ${item.name}`}
                        onClick={() => void playTrack(item.id, role)}
                      >
                        <Icon name={isPlaying ? 'pause' : 'play'} />
                      </button>
                    ) : null}
                  </div>
                  <button
                    type="button"
                    className="nct-release-title cut"
                    onClick={() => onInspectTrack(item.id)}
                  >
                    {item.name}
                  </button>
                  <small className="sub cut">
                    {artistName(item)} · {item.kind}
                  </small>
                </article>
              );
            })}
          </div>
        </SectionBlock>
      ) : null}

      {/* 5. Nghệ sĩ nổi bật */}
      {featuredArtists.length ? (
        <SectionBlock title="Nghệ sĩ nổi bật">
          <div className="pub-roster-grid">
            {featuredArtists.map((a) => (
              <button
                key={a.id}
                type="button"
                className="pub-artist-card"
                onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
              >
                <div className="pub-artist-avatar">
                  <InitialAvatar name={a.name} src={a.cover} size={96} />
                </div>
                <div className="pub-artist-name-row">
                  <h3 className="cut">{a.name}</h3>
                  {a.verified ? (
                    <span className="pub-verified-dot" title="Nghệ sĩ đã xác minh">
                      <Icon name="check" />
                    </span>
                  ) : null}
                </div>
                <small className="sub">Nghệ sĩ</small>
              </button>
            ))}
          </div>
        </SectionBlock>
      ) : null}

      {/* 6. Đang thịnh hành (Spotify-style Track List filtered by Genre) */}
      <SectionBlock
        title={selectedGenre === 'all' ? 'Đang thịnh hành' : `Đang thịnh hành · ${selectedGenre}`}
        count={filteredSongs.length}
        action={
          <button type="button" className="link" onClick={() => navigate('top')}>
            Xem bảng xếp hạng
          </button>
        }
      >
        <TrackListTable
          tracks={filteredSongs}
          onInspectTrack={onInspectTrack}
          emptyMessage="Chưa có bài hát thuộc thể loại này."
        />
      </SectionBlock>
    </div>
  );
}
