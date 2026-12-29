import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { formatDate, formatTime, norm } from '@/lib/format';
import type { Track } from '@/lib/types';
import { IntroDetailPage } from '@/features/intro/IntroDetailPage';
import { IntroFooter } from '@/features/intro/IntroFooter';
import { WaveDeck } from '@/features/intro/WaveDeck';

const DEFAULT_HERO_COPY = {
  lines: ['GrandSoniq.', 'Âm nhạc nguyên bản.'],
  copy: 'Khám phá bài hát, nghệ sĩ và playlist trực tiếp từ hệ thống GrandSoniq.',
};

export function IntroPage() {
  const { openAccessModal, accessModalOpen } = useAuth();
  const { data, artistName, visibleLists, publishedSongs } = useDemoStore();
  const { introSongId, introPlaying, introContext, toggleSample, startIntroQueue } = useAudio();

  const [slide, setSlide] = useState(0);
  const [rotate, setRotate] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const [lookup, setLookup] = useState('');
  const [genreFilter, setGenreFilter] = useState('');
  const [listMode, setListMode] = useState<'trending' | 'latest'>('trending');
  const [expanded, setExpanded] = useState(false);
  const [activeMixId, setActiveMixId] = useState<string>(data.spotlight);
  const [profileStack, setProfileStack] = useState<string[]>([]);
  const activeProfileKey = profileStack.length ? profileStack[profileStack.length - 1] : null;
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [showNavArrows, setShowNavArrows] = useState(false);

  const recordsRef = useRef<HTMLDivElement | null>(null);
  const lookupRef = useRef<HTMLInputElement | null>(null);
  const introRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const scrollType = (): ScrollBehavior =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

  const songs = useMemo(() => publishedSongs(), [publishedSongs]);
  const publicPlaylists = useMemo(() => visibleLists().filter((l) => l.enabled), [visibleLists]);

  const selectionTracks = useCallback(
    (key: string): Track[] => {
      const [type, id] = key.split('/');
      if (type === 'artist') return songs.filter((song) => song.artist === id);
      if (type === 'album') {
        const album = data.tracks.find((t) => t.id === id);
        if (!album || album.status !== 'approved') return [];
        const matched = (album.songs || []).map((sid) => songs.find((song) => song.id === sid)).filter((s): s is Track => !!s);
        return matched;
      }
      const listItem = publicPlaylists.find((l) => l.id === id);
      if (!listItem) return [];
      const ids = listItem.songs || [];
      return ids.map((sid) => songs.find((song) => song.id === sid)).filter((s): s is Track => !!s);
    },
    [data.tracks, publicPlaylists, songs]
  );

  const matchingSongs = useMemo(() => {
    const q = norm(lookup.trim());
    if (genreFilter) return songs.filter((t) => t.genre?.trim() === genreFilter);
    if (q) return songs.filter((t) => norm(`${t.name} ${artistName(t)} ${t.genre}`).includes(q));
    if (listMode === 'latest') return [...songs].sort((a, b) => b.created - a.created);
    const ranks = new Map(data.ranking.map((id, i) => [id, i]));
    return songs.filter((t) => ranks.has(t.id)).sort((a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0));
  }, [artistName, data.ranking, genreFilter, listMode, lookup, songs]);

  const performers = useMemo(() => data.artists.filter((a) => selectionTracks('artist/' + a.id).length > 0), [data.artists, selectionTracks]);
  const albums = useMemo(
    () =>
      data.tracks
        .filter((t) => t.status === 'approved' && t.kind === 'Album' && selectionTracks('album/' + t.id).length > 0)
        .sort((a, b) => b.created - a.created),
    [data.tracks, selectionTracks]
  );

  const activeMix = useMemo(() => publicPlaylists.find((l) => l.id === activeMixId) || publicPlaylists[0], [activeMixId, publicPlaylists]);

  const updateRecordEdges = useCallback(() => {
    const el = recordsRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const all = expanded || !!lookup.trim();
    setShowNavArrows(max > 1 && !all);
    setCanScrollPrev(el.scrollLeft >= 2);
    setCanScrollNext(el.scrollLeft < max - 2);
  }, [expanded, lookup]);

  useEffect(() => {
    updateRecordEdges();
    const id = window.setTimeout(updateRecordEdges, 50);
    window.addEventListener('resize', updateRecordEdges);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('resize', updateRecordEdges);
    };
  }, [matchingSongs, updateRecordEdges]);

  const banners = useMemo(() => {
    const active = data.banners.filter((b) => b.active);
    if (active.length > 0) {
      return active.map((b) => ({
        lines: [b.title, ''] as [string, string],
        copy: b.subtitle || DEFAULT_HERO_COPY.copy,
        song: b.targetType === 'song' ? b.targetId : '',
        action: b.targetType === 'playlist' ? ('intro-jump' as const) : ('sample' as const),
        label: b.targetType === 'playlist' ? 'Khám phá playlist' : 'Nghe ngay',
      }));
    }
    const topSongs = [...songs].sort((a, b) => b.plays - a.plays).slice(0, 3);
    if (topSongs.length > 0) {
      return topSongs.map((s) => ({
        lines: [s.name, artistName(s)] as [string, string],
        copy: `${s.genre || 'Âm nhạc'} · Phát hành trên GrandSoniq.`,
        song: s.id,
        action: 'sample' as const,
        label: 'Nghe ngay',
      }));
    }
    return [
      {
        lines: DEFAULT_HERO_COPY.lines as [string, string],
        copy: DEFAULT_HERO_COPY.copy,
        song: '',
        action: 'intro-jump' as const,
        label: 'Khám phá',
      },
    ];
  }, [artistName, data.banners, songs]);

  const safeSlide = banners.length ? slide % banners.length : 0;

  useEffect(() => {
    if (!rotate || banners.length <= 1) return;
    const timer = window.setInterval(() => {
      if (document.hidden || accessModalOpen || introPlaying || pointerDownRef.current || window.scrollY > 400) return;
      setSlide((s) => (s + 1) % banners.length);
    }, 11000);
    return () => window.clearInterval(timer);
  }, [accessModalOpen, banners.length, introPlaying, rotate]);

  const jumpTo = useCallback((id: string) => {
    if (id === 'intro-top') {
      introRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: scrollType() });
    } else {
      document.getElementById(id)?.scrollIntoView({ behavior: scrollType() });
    }
  }, []);

  const chooseSlide = (index: number) => {
    setRotate(false);
    setSlide((index + banners.length) % Math.max(banners.length, 1));
  };

  const resetLookup = () => {
    setLookup('');
    setGenreFilter('');
    setExpanded(false);
    lookupRef.current?.focus({ preventScroll: true });
  };

  const openProfile = useCallback((key: string) => {
    setProfileStack((prev) => (prev[prev.length - 1] === key ? prev : [...prev, key]));
    window.scrollTo({ top: 0, behavior: scrollType() });
  }, []);

  const goBackProfile = useCallback(() => {
    setProfileStack((prev) => prev.slice(0, -1));
    window.scrollTo({ top: 0, behavior: scrollType() });
  }, []);

  const leaveProfileAndJump = useCallback(
    (id: string) => {
      setProfileStack([]);
      window.setTimeout(() => jumpTo(id), 0);
    },
    [jumpTo]
  );

  const handleBrowseModeFromDetail = useCallback((mode: 'trending' | 'latest') => {
    setProfileStack([]);
    setListMode(mode);
    setExpanded(false);
    setGenreFilter('');
    setLookup('');
    window.setTimeout(() => {
      document.getElementById('browse')?.scrollIntoView({ behavior: scrollType() });
    }, 0);
  }, []);

  const handleBrowseGenreFromDetail = useCallback((genre: string) => {
    setProfileStack([]);
    setListMode('trending');
    setExpanded(false);
    setGenreFilter(genre);
    setLookup(genre);
    window.setTimeout(() => {
      document.getElementById('browse')?.scrollIntoView({ behavior: scrollType() });
    }, 0);
  }, []);

  const currentBanner = banners[safeSlide] || banners[0];
  const bannerSong =
    (currentBanner.song ? songs.find((t) => t.id === currentBanner.song) : undefined) || songs[0];
  const isTour = currentBanner.action === 'intro-jump' && publicPlaylists.length > 0;
  const bannerActionType = isTour || !bannerSong ? 'intro-jump' : 'sample';
  const bannerBtnLabel = isTour ? currentBanner.label : bannerSong ? 'Nghe ngay' : 'Khám phá';
  const bannerSongPlaying = !isTour && bannerSong && introPlaying && introSongId === bannerSong.id;

  const allExpanded = expanded || !!lookup.trim();
  const mixKey = activeMix ? 'list/' + activeMix.id : '';
  const mixSongs = activeMix ? selectionTracks(mixKey) : [];
  const mixPlaying = mixKey !== '' && introContext === mixKey && introPlaying;

  if (activeProfileKey) {
    return (
      <div
        id="intro"
        ref={introRef}
        role="region"
        aria-label="Chi tiết"
        tabIndex={-1}
        className={`${introSongId ? 'has-deck' : ''} ${introPlaying ? 'is-playing' : ''}`.trim()}
      >
        <WaveDeck />
        <IntroDetailPage
          selectionKey={activeProfileKey}
          songs={selectionTracks(activeProfileKey)}
          albums={albums}
          onBack={goBackProfile}
          onOpenProfile={openProfile}
          onGoHome={() => {
            setProfileStack([]);
            window.scrollTo({ top: 0, behavior: scrollType() });
          }}
          onJumpSection={leaveProfileAndJump}
          onOpenLogin={() => openAccessModal()}
          onBrowseMode={handleBrowseModeFromDetail}
          onBrowseGenre={handleBrowseGenreFromDetail}
        />
      </div>
    );
  }

  return (
    <div
      id="intro"
      ref={introRef}
      role="main"
      tabIndex={-1}
      className={`${introSongId ? 'has-deck' : ''} ${introPlaying ? 'is-playing' : ''}`.trim()}
    >
      <section
        className="showcase"
        id="intro-top"
        aria-label="Nổi bật trên GrandSoniq"
        aria-roledescription="Trình chiếu"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('button,a')) {
            pointerDownRef.current = null;
          } else {
            pointerDownRef.current = { x: e.clientX, y: e.clientY };
          }
        }}
        onPointerCancel={() => {
          pointerDownRef.current = null;
        }}
        onPointerUp={(e) => {
          const down = pointerDownRef.current;
          pointerDownRef.current = null;
          if (!down) return;
          const dx = e.clientX - down.x;
          const dy = e.clientY - down.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.7) {
            chooseSlide(slide - Math.sign(dx));
          }
        }}
      >
        {banners.map((_, i) => (
          <div key={i} className={`show-scene${i === safeSlide ? ' active' : ''}`} aria-hidden="true" />
        ))}
        <header className="intro-header">
          <a
            className="intro-wordmark"
            href="#intro-top"
            onClick={(e) => {
              e.preventDefault();
              jumpTo('intro-top');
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
                jumpTo('browse');
              }}
            >
              Bài hát
            </a>
            {publicPlaylists.length > 0 ? (
              <a
                href="#playlists"
                onClick={(e) => {
                  e.preventDefault();
                  jumpTo('playlists');
                }}
              >
                Playlist
              </a>
            ) : null}
            {performers.length > 0 ? (
              <a
                href="#performers"
                onClick={(e) => {
                  e.preventDefault();
                  jumpTo('performers');
                }}
              >
                Nghệ sĩ
              </a>
            ) : null}
            <button type="button" className="pill intro-login" onClick={() => openAccessModal()}>
              Đăng nhập
            </button>
          </nav>
        </header>

        <div className="show-copy reveal" key={safeSlide}>
          <h1 id="intro-title">
            {currentBanner.lines[0]}{' '}
            {currentBanner.lines[1] ? <span>{currentBanner.lines[1]}</span> : null}
          </h1>
          <p>{currentBanner.copy}</p>
        </div>

        <div className="show-actions">
          <button
            type="button"
            className="pill intro-primary"
            aria-pressed={bannerActionType === 'sample' ? Boolean(bannerSongPlaying) : undefined}
            onClick={() => {
              if (bannerActionType === 'intro-jump') {
                jumpTo(isTour ? 'playlists' : 'browse');
              } else if (bannerSong) {
                if (bannerSong.id === introSongId) void toggleSample(bannerSong.id);
                else startIntroQueue('hero', songs, bannerSong.id);
              }
            }}
          >
            <Icon name={bannerActionType === 'sample' ? (bannerSongPlaying ? 'pause' : 'play') : 'arrow'} />
            <span>{bannerSongPlaying ? 'Tạm dừng' : bannerBtnLabel}</span>
          </button>

          {bannerSong ? (
            <button
              type="button"
              className="track-credit"
              aria-pressed={introPlaying && introSongId === bannerSong.id}
              aria-label={`${introPlaying && introSongId === bannerSong.id ? 'Tạm dừng' : 'Nghe thử'} ${bannerSong.name} · ${artistName(bannerSong)}`}
              onClick={() => {
                if (bannerSong.id === introSongId) void toggleSample(bannerSong.id);
                else startIntroQueue('hero', songs, bannerSong.id);
              }}
            >
              <Icon name="wave" />
              <span className="cut">
                {bannerSong.name}
                <small className="cut">{artistName(bannerSong)}</small>
              </span>
            </button>
          ) : null}
        </div>

        <div
          className="slide-tools"
          role="group"
          aria-label="Chọn nội dung nổi bật"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
              e.preventDefault();
              chooseSlide(slide + (e.key === 'ArrowLeft' ? -1 : 1));
            }
          }}
        >
          {banners.map((b, i) => (
            <button
              key={i}
              type="button"
              className="dot"
              aria-current={i === safeSlide ? 'true' : 'false'}
              aria-label={b.lines.filter(Boolean).join(' ')}
              onClick={() => chooseSlide(i)}
            />
          ))}
          <button
            type="button"
            className="rotation"
            aria-label={rotate ? 'Tạm dừng trình chiếu' : 'Tự động chuyển ảnh'}
            onClick={() => setRotate((r) => !r)}
          >
            <Icon name={rotate ? 'pause' : 'play'} />
          </button>
        </div>
      </section>

      <section className="browse" id="browse" aria-labelledby="record-heading">
        <div className="browse-start">
          <form
            role="search"
            className="entry-search"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              lookupRef.current?.blur();
              document.getElementById('browse')?.scrollIntoView({ behavior: scrollType() });
            }}
          >
            <input
              id="lookup"
              ref={lookupRef}
              value={lookup}
              onChange={(e) => {
                setLookup(e.target.value);
                setGenreFilter('');
                setExpanded(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') resetLookup();
              }}
              aria-label="Tìm bài hát, nghệ sĩ hoặc thể loại"
              placeholder="Tìm bài hát, nghệ sĩ, thể loại"
              maxLength={100}
              enterKeyHint="search"
            />
            {lookup ? (
              <button type="button" className="clear-btn" aria-label="Xóa tìm kiếm" onClick={resetLookup}>
                <Icon name="close" />
              </button>
            ) : null}
            <button type="submit" className="search-go" aria-label="Tìm kiếm">
              <Icon name="search" />
            </button>
          </form>
        </div>

        <div className="record-top">
          <h2 id="record-heading" aria-live="polite" tabIndex={-1} hidden={!lookup.trim()}>
            {genreFilter || `Kết quả tìm kiếm (${matchingSongs.length})`}
          </h2>
          {!lookup.trim() ? (
            <div className="record-modes" role="group" aria-label="Chọn danh sách bài hát">
              <button
                type="button"
                aria-pressed={listMode === 'trending'}
                onClick={() => {
                  setListMode('trending');
                  setGenreFilter('');
                  setExpanded(false);
                }}
              >
                Đang thịnh hành
              </button>
              <button
                type="button"
                aria-pressed={listMode === 'latest'}
                onClick={() => {
                  setListMode('latest');
                  setGenreFilter('');
                  setExpanded(false);
                }}
              >
                Mới phát hành
              </button>
            </div>
          ) : null}
          {showNavArrows ? (
            <div className="record-nav">
              <button
                type="button"
                className="icon-btn"
                title="Xem các bài trước"
                aria-label="Xem các bài trước"
                disabled={!canScrollPrev}
                onClick={() => recordsRef.current?.scrollBy({ left: -(recordsRef.current.clientWidth * 0.82), behavior: scrollType() })}
              >
                <Icon name="chevron" />
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Xem các bài tiếp theo"
                aria-label="Xem các bài tiếp theo"
                disabled={!canScrollNext}
                onClick={() => recordsRef.current?.scrollBy({ left: recordsRef.current.clientWidth * 0.82, behavior: scrollType() })}
              >
                <Icon name="chevron" />
              </button>
            </div>
          ) : null}
        </div>

        <div
          className={`records ${allExpanded ? 'all' : ''}`.trim()}
          id="records"
          ref={recordsRef}
          aria-label="Danh sách bài hát"
          role="group"
          onScroll={updateRecordEdges}
        >
          {matchingSongs.map((song) => {
            const playing = introPlaying && introSongId === song.id;
            return (
              <button
                key={song.id}
                type="button"
                className="record"
                aria-pressed={playing}
                aria-label={`${playing ? 'Tạm dừng' : 'Nghe thử'} ${song.name} · ${artistName(song)}`}
                onClick={() => {
                  if (song.id === introSongId) void toggleSample(song.id);
                  else startIntroQueue('browse', matchingSongs, song.id);
                }}
              >
                <Artwork item={song} />
                <span className="cover-play">
                  <Icon name={playing ? 'pause' : 'play'} />
                </span>
                <span className="cut record-title">{song.name}</span>
                <small className="cut">
                  {artistName(song)}
                  {listMode === 'latest' && !lookup.trim() ? ` · ${formatDate(song.created)}` : ''}
                </small>
              </button>
            );
          })}
        </div>

        {!matchingSongs.length ? (
          <p className="no-results" role="status">
            {lookup.trim()
              ? `Không tìm thấy “${lookup.trim()}”. Hãy thử tên nghệ sĩ, bài hát hoặc thể loại khác.`
              : listMode === 'latest'
                ? 'Chưa có bài hát được phát hành.'
                : 'Chưa có bài hát trong bảng xếp hạng.'}
          </p>
        ) : null}

        {!lookup.trim() && matchingSongs.length > 0 && (expanded || showNavArrows) ? (
          <button
            type="button"
            className="pill browse-more"
            aria-controls="records"
            aria-expanded={expanded}
            onClick={() => {
              const next = !expanded;
              setExpanded(next);
              if (!next) document.getElementById('browse')?.scrollIntoView({ behavior: scrollType() });
            }}
          >
            {expanded ? 'Thu gọn' : 'Xem thêm bài hát'}
          </button>
        ) : null}
      </section>

      <WaveDeck />

      {activeMix && songs.length > 0 ? (
        <section className="listen-section" id="playlists" aria-labelledby="playlist-heading">
          <h2 id="playlist-heading">Playlist chọn lọc</h2>
          <div id="mix-feature">
            <div className="mix-visual">
              <Artwork item={activeMix} />
              <div className="mix-copy">
                <div className="byline">
                  <Icon name="wave" />
                  GrandSoniq
                </div>
                <h3>{activeMix.name}</h3>
                <p>{mixSongs.map(artistName).filter(Boolean).join(' · ') || 'Playlist chọn lọc trên GrandSoniq.'}</p>
                <button
                  type="button"
                  className="pill play-set"
                  aria-pressed={mixPlaying}
                  onClick={() => {
                    const same = mixKey === introContext && mixSongs.some((t) => t.id === introSongId);
                    startIntroQueue(mixKey, mixSongs, same ? introSongId : mixSongs[0].id);
                  }}
                >
                  <Icon name={mixPlaying ? 'pause' : 'play'} />
                  <span>{mixPlaying ? 'Tạm dừng' : 'Phát playlist'}</span>
                </button>
              </div>
            </div>
            <div className="mix-tracks">
              {mixSongs.map((song, i) => {
                const playing = introSongId === song.id && introPlaying;
                return (
                  <button
                    key={song.id}
                    type="button"
                    className="mix-song"
                    aria-pressed={playing}
                    aria-label={`${playing ? 'Tạm dừng' : 'Phát'} ${song.name} · ${artistName(song)}`}
                    onClick={() => startIntroQueue(mixKey, mixSongs, song.id)}
                  >
                    <span className="mix-order">{String(i + 1).padStart(2, '0')}</span>
                    <Artwork item={song} />
                    <span className="grow">
                      <strong className="cut">{song.name}</strong>
                      <small className="cut">{artistName(song)}</small>
                    </span>
                    <span className="mix-length">{formatTime(song.duration || 24)}</span>
                    <span className="line-play">
                      <Icon name={playing ? 'pause' : 'play'} />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
          {publicPlaylists.length >= 2 ? (
            <div id="mix-picker" aria-label="Chọn playlist" role="group">
              {publicPlaylists.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  aria-pressed={activeMix.id === l.id}
                  aria-controls="mix-feature"
                  onClick={() => setActiveMixId(l.id)}
                >
                  <Artwork item={l} />
                  <span className="cut">{l.name}</span>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {performers.length > 0 ? (
        <section className="listen-section" id="performers" aria-labelledby="performers-heading">
          <h2 id="performers-heading">Nghệ sĩ nổi bật</h2>
          <div className="performer-list">
            {performers.map((a) => (
              <button key={a.id} type="button" className="performer" onClick={() => openProfile('artist/' + a.id)}>
                <Artwork item={a} />
                <strong className="cut">{a.name}</strong>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {albums.length > 0 ? (
        <section className="listen-section" id="new-albums" aria-labelledby="albums-heading">
          <h2 id="albums-heading">Album mới phát hành</h2>
          <div className="album-list">
            {albums.map((a) => (
              <button key={a.id} type="button" className="new-album" onClick={() => openProfile('album/' + a.id)}>
                <Artwork item={a} />
                <strong className="cut">{a.name}</strong>
                <small className="cut">{artistName(a)}</small>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      <IntroFooter
        onJump={jumpTo}
        onBrowseMode={(mode) => {
          setListMode(mode);
          setExpanded(false);
          setGenreFilter('');
          setLookup('');
          document.getElementById('browse')?.scrollIntoView({ behavior: scrollType() });
        }}
        onBrowseGenre={(genre) => {
          setListMode('trending');
          setExpanded(false);
          setGenreFilter(genre);
          setLookup(genre);
          document.getElementById('browse')?.scrollIntoView({ behavior: scrollType() });
        }}
      />
    </div>
  );
}
