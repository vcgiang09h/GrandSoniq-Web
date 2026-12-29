import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { TierPill } from '@/components/StatusTag';
import { IntroFooter } from '@/features/intro/IntroFooter';
import { formatDate, formatTime, num } from '@/lib/format';
import type { Artist, Track } from '@/lib/types';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';

export function IntroDetailPage({
  selectionKey,
  songs,
  albums,
  onBack,
  onOpenProfile,
  onGoHome,
  onJumpSection,
  onOpenLogin,
  onBrowseMode,
  onBrowseGenre,
}: {
  selectionKey: string;
  songs: Track[];
  albums: Track[];
  onBack: () => void;
  onOpenProfile: (key: string) => void;
  onGoHome: () => void;
  onJumpSection: (id: string) => void;
  onOpenLogin: () => void;
  onBrowseMode: (mode: 'trending' | 'latest') => void;
  onBrowseGenre: (genre: string) => void;
}) {
  const { data, artistName } = useDemoStore();
  const { introSongId, introPlaying, introContext, startIntroQueue, toggleSample } = useAudio();

  const [type, id] = selectionKey.split('/');
  const isArtist = type === 'artist';
  const item: Artist | Track | undefined = isArtist
    ? data.artists.find((a) => a.id === id)
    : data.tracks.find((t) => t.id === id);

  const renderHeader = () => (
    <header className="intro-header intro-detail-header">
      <a
        className="intro-wordmark"
        href="#intro-top"
        onClick={(e) => {
          e.preventDefault();
          onGoHome();
        }}
      >
        <img alt="" src="/assets/logo.png" />
        GrandSoniq
      </a>
      <nav className="intro-links" aria-label="Khám phá">
        <a
          href="#browse"
          onClick={(e) => {
            e.preventDefault();
            onJumpSection('browse');
          }}
        >
          Bài hát
        </a>
        <a
          href="#playlists"
          onClick={(e) => {
            e.preventDefault();
            onJumpSection('playlists');
          }}
        >
          Playlist
        </a>
        <a
          href="#performers"
          onClick={(e) => {
            e.preventDefault();
            onJumpSection('performers');
          }}
        >
          Nghệ sĩ
        </a>
        <button type="button" className="pill intro-login" onClick={onOpenLogin}>
          Đăng nhập
        </button>
      </nav>
    </header>
  );

  if (!item) {
    return (
      <div className="intro-detail-shell">
        {renderHeader()}
        <div className="intro-detail-body">
          <div className="detail-top-bar">
            <button type="button" className="detail-back-btn" onClick={onBack}>
              <Icon name="chevron" />
              Quay lại
            </button>
          </div>
          <p className="no-results">Không tìm thấy nội dung này hoặc nội dung chưa được phát hành.</p>
        </div>
        <IntroFooter onJump={onJumpSection} onBrowseMode={onBrowseMode} onBrowseGenre={onBrowseGenre} />
      </div>
    );
  }

  const artistObj = isArtist
    ? (item as Artist)
    : data.artists.find((a) => a.id === (item as Track).artist);
  const genres = [...new Set(songs.map((t) => t.genre).filter(Boolean))];
  const totalDuration = songs.reduce((sum, s) => sum + (s.duration || 24), 0);
  const totalPlays = songs.reduce((sum, s) => sum + (Number(s.plays) || 0), 0);
  const setPlaying = introContext === selectionKey && introPlaying;
  const ctaTitle = isArtist ? 'Nghe ngay' : 'Phát album';
  const artistAlbums = isArtist ? albums.filter((alb) => alb.artist === item.id) : [];

  const handlePlayAll = () => {
    if (!songs.length) return;
    if (setPlaying) {
      void toggleSample(introSongId);
      return;
    }
    const same = selectionKey === introContext && songs.some((t) => t.id === introSongId);
    startIntroQueue(selectionKey, songs, same ? introSongId : songs[0].id);
  };

  return (
    <div className="intro-detail-shell">
      {renderHeader()}

      <main className="intro-detail-body">
        <div className="detail-top-bar">
          <button type="button" className="detail-back-btn" onClick={onBack}>
            <Icon name="chevron" />
            Quay lại
          </button>
          <span className="sub">{isArtist ? 'Trang nghệ sĩ' : 'Trang album'}</span>
        </div>

        <section className={`intro-detail-hero ${isArtist ? 'is-artist' : ''}`}>
          <div className={`intro-detail-art ${isArtist ? 'round' : ''}`}>
            <Artwork item={item} />
          </div>
          <div className="intro-detail-copy">
            <div className="pub-hero-badges">
              <TierPill tone="lime">{isArtist ? 'Nghệ sĩ' : 'Album'}</TierPill>
              {isArtist && (item as Artist).verified ? (
                <TierPill tone="lime">
                  <Icon name="check" /> Đã xác minh
                </TierPill>
              ) : null}
              {!isArtist && (item as Track).genre ? <TierPill>{(item as Track).genre}</TierPill> : null}
            </div>

            <h1>{item.name}</h1>

            {isArtist ? (
              <p className="intro-detail-desc">
                {(item as Artist).bio || genres.join(' · ') || 'Nghệ sĩ trên GrandSoniq.'}
              </p>
            ) : (
              <div className="intro-detail-meta">
                {artistObj ? (
                  <button
                    type="button"
                    className="dp-inline-link"
                    onClick={() => onOpenProfile('artist/' + artistObj.id)}
                  >
                    {artistObj.name}
                  </button>
                ) : (
                  <span>{artistName(item as Track)}</span>
                )}
                <span aria-hidden="true">·</span>
                <span>{formatDate((item as Track).created)}</span>
              </div>
            )}

            <div className="intro-detail-stats">
              <span>
                <strong>{num(songs.length)}</strong> bài hát
              </span>
              <span aria-hidden="true">·</span>
              <span>
                <strong>{formatTime(totalDuration)}</strong> thời lượng
              </span>
              {totalPlays > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong>{num(totalPlays)}</strong> lượt nghe
                  </span>
                </>
              ) : null}
            </div>

            <div className="dp-hero-actions">
              <button
                type="button"
                className="pill dp-play-cta intro-detail-play"
                disabled={!songs.length}
                aria-pressed={setPlaying}
                onClick={handlePlayAll}
              >
                <Icon name={setPlaying ? 'pause' : 'play'} />
                <span>{setPlaying ? 'Tạm dừng' : ctaTitle}</span>
              </button>
              <button type="button" className="btn" onClick={onOpenLogin}>
                Đăng nhập để lưu thư viện
              </button>
            </div>
          </div>
        </section>

        <section className="intro-detail-section" aria-labelledby="intro-detail-tracks-heading">
          <div className="intro-detail-section-head">
            <h2 id="intro-detail-tracks-heading">Danh sách bài hát</h2>
            <span className="sub">{songs.length} bài</span>
          </div>

          {songs.length ? (
            <div className="intro-detail-tracks">
              {songs.map((song, i) => {
                const playing = introSongId === song.id && introPlaying;
                return (
                  <button
                    key={song.id}
                    type="button"
                    className="mix-song"
                    aria-pressed={playing}
                    aria-label={`${playing ? 'Tạm dừng' : 'Phát'} ${song.name} · ${artistName(song)}`}
                    onClick={() => {
                      if (song.id === introSongId) void toggleSample(song.id);
                      else startIntroQueue(selectionKey, songs, song.id);
                    }}
                  >
                    <span className="mix-order">{String(i + 1).padStart(2, '0')}</span>
                    <Artwork item={song} />
                    <span className="grow">
                      <strong className="cut">{song.name}</strong>
                      <small className="cut">{artistName(song)}</small>
                    </span>
                    <span className="mix-length">{song.genre || ''}</span>
                    <span className="mix-length">{formatTime(song.duration || 24)}</span>
                    <span className="line-play">
                      <Icon name={playing ? 'pause' : 'play'} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="no-results">Chưa có bài hát được phát hành.</p>
          )}
        </section>

        {artistAlbums.length > 0 ? (
          <section className="intro-detail-section" aria-labelledby="intro-artist-albums-heading">
            <div className="intro-detail-section-head">
              <h2 id="intro-artist-albums-heading">Album phát hành</h2>
              <span className="sub">{artistAlbums.length} album</span>
            </div>
            <div className="album-list">
              {artistAlbums.map((alb) => (
                <button
                  key={alb.id}
                  type="button"
                  className="new-album"
                  onClick={() => onOpenProfile('album/' + alb.id)}
                >
                  <Artwork item={alb} />
                  <strong className="cut">{alb.name}</strong>
                  <small className="cut">{formatDate(alb.created)}</small>
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <IntroFooter onJump={onJumpSection} onBrowseMode={onBrowseMode} onBrowseGenre={onBrowseGenre} />
    </div>
  );
}
