import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { resolveGuestPreviewSeconds } from "@/auth/permissions";
import { useAuth } from "@/auth/useAuth";
import { Artwork, InitialAvatar } from "@/components/Artwork";
import { Icon } from "@/components/Icons";
import { EmptyState, TierPill } from "@/components/StatusTag";
import { GenreShowcaseGrid } from "@/components/GenreShowcaseGrid";
import { IntroDetailPage } from "@/features/intro/IntroDetailPage";
import { IntroFooter } from "@/features/intro/IntroFooter";
import { IntroHeader } from "@/features/intro/IntroHeader";
import { WaveDeck } from "@/features/intro/WaveDeck";
import {
  filterTracksForGenre,
  genreSelectionKey,
  parseGenreSelectionKey,
  resolveGenreCatalog,
  resolveGenreEntry,
} from "@/lib/genres";
import { isRemoteMediaUrl } from "@/lib/repositories/converters";
import { useAudio } from "@/lib/useAudio";
import { useDemoStore } from "@/lib/useDemoStore";
import { formatDate, formatTime, norm, num } from "@/lib/format";
import type { Track } from "@/lib/types";

const DEFAULT_HERO_COPY = {
  lines: ["GrandSoniq.", "Âm nhạc nguyên bản."],
  copy: "Khám phá bài hát, nghệ sĩ, BXH thịnh hành và playlist chọn lọc trực tiếp trên GrandSoniq.",
};

function isImageUrl(name: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg)(?:$|[?#])/i.test(name);
}

export function IntroPage() {
  const { openAccessModal, accessModalOpen } = useAuth();
  const {
    data,
    activeUid,
    mediaURLs,
    artistName,
    visibleLists,
    publishedSongs,
  } = useDemoStore();
  const {
    introSongId,
    introPlaying,
    introContext,
    toggleSample,
    startIntroQueue,
  } = useAudio();

  const [slide, setSlide] = useState(0);
  const [rotate, setRotate] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [lookup, setLookup] = useState("");
  const [genreFilter, setGenreFilter] = useState("");
  const [listMode, setListMode] = useState<"trending" | "latest">("trending");
  const [expanded, setExpanded] = useState(false);
  const [activeMixId, setActiveMixId] = useState<string>(data.spotlight);
  const [profileStack, setProfileStack] = useState<string[]>([]);
  const activeProfileKey = profileStack.length
    ? profileStack[profileStack.length - 1]
    : null;
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(false);
  const [showNavArrows, setShowNavArrows] = useState(false);

  const recordsRef = useRef<HTMLDivElement | null>(null);
  const introRef = useRef<HTMLDivElement | null>(null);
  const pointerDownRef = useRef<{ x: number; y: number } | null>(null);

  const scrollType = (): ScrollBehavior =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth";

  const previewSeconds = resolveGuestPreviewSeconds(data.plans);
  const isGuestPreview = !activeUid;

  const songs = useMemo(() => publishedSongs(), [publishedSongs]);
  const publicPlaylists = useMemo(
    () => visibleLists().filter((l) => l.enabled),
    [visibleLists],
  );
  const topChart = useMemo(() => songs.slice(0, 5), [songs]);

  const selectionTracks = useCallback(
    (key: string): Track[] => {
      const [type, id] = key.split("/");
      if (type === "artist") return songs.filter((song) => song.artist === id);
      if (type === "genre") {
        const decoded = parseGenreSelectionKey(id || "");
        return filterTracksForGenre(songs, { id: decoded, name: decoded });
      }
      if (type === "song") {
        const single = songs.find((song) => song.id === id);
        return single ? [single] : [];
      }
      if (type === "album") {
        const album = data.tracks.find((t) => t.id === id);
        if (!album || album.status !== "approved") return [];
        return (album.songs || [])
          .map((sid) => songs.find((song) => song.id === sid))
          .filter((s): s is Track => !!s);
      }
      const listItem = publicPlaylists.find((l) => l.id === id);
      if (!listItem) return [];
      const ids = listItem.songs || [];
      return ids
        .map((sid) => songs.find((song) => song.id === sid))
        .filter((s): s is Track => !!s);
    },
    [data.tracks, publicPlaylists, songs],
  );

  const matchingSongs = useMemo(() => {
    const q = norm(lookup.trim());
    if (genreFilter)
      return songs.filter((t) => norm(t.genre || "") === norm(genreFilter));
    if (q)
      return songs.filter((t) =>
        norm(`${t.name} ${artistName(t)} ${t.genre}`).includes(q),
      );
    if (listMode === "latest")
      return [...songs].sort((a, b) => b.created - a.created);
    if (data.ranking.length > 0) {
      const ranks = new Map(data.ranking.map((id, i) => [id, i]));
      const ranked = songs
        .filter((t) => ranks.has(t.id))
        .sort((a, b) => (ranks.get(a.id) ?? 0) - (ranks.get(b.id) ?? 0));
      if (ranked.length > 0) return ranked;
    }
    return songs;
  }, [artistName, data.ranking, genreFilter, listMode, lookup, songs]);

  const performers = useMemo(
    () =>
      data.artists.filter((a) => selectionTracks("artist/" + a.id).length > 0),
    [data.artists, selectionTracks],
  );

  const albums = useMemo(
    () =>
      data.tracks
        .filter(
          (t) =>
            t.status === "approved" &&
            t.kind === "Album" &&
            selectionTracks("album/" + t.id).length > 0,
        )
        .sort((a, b) => b.created - a.created),
    [data.tracks, selectionTracks],
  );

  const genreCatalog = useMemo(
    () => resolveGenreCatalog(data.genres, songs, data.artists),
    [data.artists, data.genres, songs],
  );

  const activeMix = useMemo(
    () =>
      publicPlaylists.find((l) => l.id === activeMixId) ||
      publicPlaylists.find((l) => selectionTracks("list/" + l.id).length > 0) ||
      publicPlaylists[0],
    [activeMixId, publicPlaylists, selectionTracks],
  );

  const updateRecordEdges = useCallback(() => {
    const el = recordsRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const all = expanded || !!lookup.trim() || !!genreFilter;
    setShowNavArrows(max > 1 && !all);
    setCanScrollPrev(el.scrollLeft >= 2);
    setCanScrollNext(el.scrollLeft < max - 2);
  }, [expanded, genreFilter, lookup]);

  useEffect(() => {
    updateRecordEdges();
    const id = window.setTimeout(updateRecordEdges, 50);
    window.addEventListener("resize", updateRecordEdges);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("resize", updateRecordEdges);
    };
  }, [matchingSongs, updateRecordEdges]);

  const banners = useMemo(() => {
    const active = data.banners.filter((b) => b.active);
    if (active.length > 0) {
      return active.map((b) => {
        const attachmentImg =
          b.hasAttachment && b.attachmentName && isImageUrl(b.attachmentName)
            ? isRemoteMediaUrl(b.attachmentName)
              ? b.attachmentName
              : mediaURLs.get(b.attachmentName) || ""
            : "";
        return {
          lines: [b.title, ""] as [string, string],
          copy: b.subtitle || DEFAULT_HERO_COPY.copy,
          song: b.targetType === "song" ? b.targetId : "",
          imageUrl: attachmentImg,
          badge: "NỔI BẬT HÔM NAY",
          action:
            b.targetType === "playlist"
              ? ("intro-jump" as const)
              : ("sample" as const),
          label:
            b.targetType === "playlist" ? "Khám phá playlist" : "Nghe thử ngay",
        };
      });
    }
    const topSongs = songs.slice(0, 3);
    if (topSongs.length > 0) {
      return topSongs.map((s, idx) => ({
        lines: [s.name, artistName(s)] as [string, string],
        copy: `${s.genre || "Âm nhạc"} · ${num(s.plays)} lượt nghe trên GrandSoniq.`,
        song: s.id,
        imageUrl: "",
        badge: idx === 0 ? "TOP 1 THỊNH HÀNH" : `TOP ${idx + 1} THỊNH HÀNH`,
        action: "sample" as const,
        label: "Nghe thử ngay",
      }));
    }
    return [
      {
        lines: DEFAULT_HERO_COPY.lines as [string, string],
        copy: DEFAULT_HERO_COPY.copy,
        song: "",
        imageUrl: "",
        badge: "GRANDSONIQ",
        action: "intro-jump" as const,
        label: "Khám phá ngay",
      },
    ];
  }, [artistName, data.banners, mediaURLs, songs]);

  const safeSlide = banners.length ? slide % banners.length : 0;

  useEffect(() => {
    if (!rotate || banners.length <= 1) return;
    const timer = window.setInterval(() => {
      if (
        document.hidden ||
        accessModalOpen ||
        introPlaying ||
        pointerDownRef.current ||
        window.scrollY > 400
      )
        return;
      setSlide((s) => (s + 1) % banners.length);
    }, 11000);
    return () => window.clearInterval(timer);
  }, [accessModalOpen, banners.length, introPlaying, rotate]);

  const jumpTo = useCallback((id: string) => {
    if (id === "intro-top") {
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
    setLookup("");
    setGenreFilter("");
    setExpanded(false);
  };

  const openProfile = useCallback((key: string) => {
    setProfileStack((prev) =>
      prev[prev.length - 1] === key ? prev : [...prev, key],
    );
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
    [jumpTo],
  );

  const handleBrowseModeFromDetail = useCallback(
    (mode: "trending" | "latest") => {
      setProfileStack([]);
      setListMode(mode);
      setExpanded(false);
      setGenreFilter("");
      setLookup("");
      window.setTimeout(() => {
        document
          .getElementById("browse")
          ?.scrollIntoView({ behavior: scrollType() });
      }, 0);
    },
    [],
  );

  const handleBrowseGenreFromDetail = useCallback(
    (genre: string) => {
      const key = genreSelectionKey(resolveGenreEntry(data.genres, { name: genre }));
      setGenreFilter("");
      setLookup("");
      setProfileStack((prev) =>
        prev[prev.length - 1] === key ? prev : [...prev, key],
      );
      window.scrollTo({ top: 0, behavior: scrollType() });
    },
    [data.genres],
  );

  const handleSearchFromDetail = useCallback(() => {
    setProfileStack([]);
    window.setTimeout(() => {
      document
        .getElementById("browse")
        ?.scrollIntoView({ behavior: scrollType() });
    }, 0);
  }, []);

  const currentBanner = banners[safeSlide] || banners[0];
  const bannerSong =
    (currentBanner.song
      ? songs.find((t) => t.id === currentBanner.song)
      : undefined) || songs[0];
  const isTour =
    currentBanner.action === "intro-jump" && publicPlaylists.length > 0;
  const bannerActionType = isTour || !bannerSong ? "intro-jump" : "sample";
  const bannerBtnLabel = isTour
    ? currentBanner.label
    : bannerSong
      ? isGuestPreview
        ? `Nghe thử ${previewSeconds}s`
        : "Nghe ngay"
      : "Khám phá";
  const bannerSongPlaying =
    !isTour && bannerSong && introPlaying && introSongId === bannerSong.id;

  const allExpanded = expanded || !!lookup.trim() || !!genreFilter;
  const mixKey = activeMix ? "list/" + activeMix.id : "";
  const mixSongs = activeMix ? selectionTracks(mixKey) : [];
  const mixPlaying = mixKey !== "" && introContext === mixKey && introPlaying;
  const activeMixPublisher = activeMix
    ? data.companies.find(
        (c) =>
          c.id === activeMix.publisherId ||
          c.id === activeMix.ownerId ||
          c.representativeUid === activeMix.ownerId,
      )
    : undefined;

  if (activeProfileKey) {
    return (
      <div
        id="intro"
        ref={introRef}
        role="region"
        aria-label="Chi tiết"
        tabIndex={-1}
        className={`${introSongId ? "has-deck" : ""} ${introPlaying ? "is-playing" : ""}`.trim()}
      >
        <WaveDeck onInspectSong={(sid) => openProfile("song/" + sid)} />
        <IntroDetailPage
          selectionKey={activeProfileKey}
          songs={selectionTracks(activeProfileKey)}
          albums={albums}
          searchValue={lookup}
          hasPlaylists={publicPlaylists.length > 0}
          hasPerformers={performers.length > 0}
          onSearchChange={(val) => {
            setLookup(val);
            setGenreFilter("");
            setExpanded(false);
          }}
          onSearchSubmit={handleSearchFromDetail}
          onSearchClear={resetLookup}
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
      className={`${introSongId ? "has-deck" : ""} ${introPlaying ? "is-playing" : ""}`.trim()}
    >
      <IntroHeader
        searchValue={lookup}
        onSearchChange={(val) => {
          setLookup(val);
          setGenreFilter("");
          setExpanded(false);
        }}
        onSearchSubmit={() =>
          document
            .getElementById("browse")
            ?.scrollIntoView({ behavior: scrollType() })
        }
        onSearchClear={resetLookup}
        onGoHome={() => jumpTo("intro-top")}
        onJumpSection={jumpTo}
        hasPlaylists={publicPlaylists.length > 0}
        hasPerformers={performers.length > 0}
      />

      <div className="intro-container" id="intro-top">
        {/* 1. Split Hero Banner + Top 5 BXH (đồng bộ ListenerHomeSection) */}
        <section
          className="nct-hero-grid intro-hero-section"
          aria-label="Nổi bật trên GrandSoniq"
          aria-roledescription="Trình chiếu"
          onPointerDown={(e) => {
            if ((e.target as HTMLElement).closest("button,a")) {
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
          <article className="nct-hero-banner intro-hero-banner">
            {currentBanner.imageUrl ? (
              <div className="nct-hero-art">
                <img
                  className="intro-hero-attachment"
                  alt={currentBanner.lines[0]}
                  src={currentBanner.imageUrl}
                />
              </div>
            ) : bannerSong ? (
              <div className="nct-hero-art">
                <Artwork item={bannerSong} />
              </div>
            ) : (
              <div className="nct-hero-art intro-hero-logo-art">
                <img alt="" src="/assets/logo.png" />
              </div>
            )}

            <div className="nct-hero-copy reveal" key={safeSlide}>
              <div className="intro-hero-pills">
                <TierPill tone="lime">{currentBanner.badge}</TierPill>
                {isGuestPreview ? (
                  <TierPill>Nghe thử {previewSeconds} giây</TierPill>
                ) : null}
              </div>

              <h1 id="intro-title">
                {currentBanner.lines[0]}
                {currentBanner.lines[1] ? (
                  <span className="intro-hero-artist">
                    {currentBanner.lines[1]}
                  </span>
                ) : null}
              </h1>

              <p className="nct-hero-sub">{currentBanner.copy}</p>

              <div className="tools intro-hero-actions">
                <button
                  type="button"
                  className="btn primary dp-play-cta"
                  aria-pressed={
                    bannerActionType === "sample"
                      ? Boolean(bannerSongPlaying)
                      : undefined
                  }
                  onClick={() => {
                    if (bannerActionType === "intro-jump") {
                      jumpTo(isTour ? "playlists" : "browse");
                    } else if (bannerSong) {
                      if (bannerSong.id === introSongId)
                        void toggleSample(bannerSong.id);
                      else startIntroQueue("hero", songs, bannerSong.id);
                    }
                  }}
                >
                  <Icon
                    name={
                      bannerActionType === "sample"
                        ? bannerSongPlaying
                          ? "pause"
                          : "play"
                        : "arrow"
                    }
                  />
                  <span>{bannerSongPlaying ? "Tạm dừng" : bannerBtnLabel}</span>
                </button>

                {bannerSong ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => openProfile("song/" + bannerSong.id)}
                  >
                    Chi tiết
                  </button>
                ) : null}

                {isGuestPreview ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() => openAccessModal()}
                  >
                    Đăng nhập nghe trọn vẹn
                  </button>
                ) : null}
              </div>

              {banners.length > 1 ? (
                <div
                  className="intro-hero-controls"
                  role="group"
                  aria-label="Chọn nội dung nổi bật"
                  onKeyDown={(e) => {
                    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                      e.preventDefault();
                      chooseSlide(slide + (e.key === "ArrowLeft" ? -1 : 1));
                    }
                  }}
                >
                  <div className="nct-dots">
                    {banners.map((b, i) => (
                      <button
                        key={i}
                        type="button"
                        className={i === safeSlide ? "active" : ""}
                        aria-current={i === safeSlide ? "true" : "false"}
                        aria-label={b.lines.filter(Boolean).join(" ")}
                        onClick={() => chooseSlide(i)}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="icon-btn intro-rotation-btn"
                    title={rotate ? "Tạm dừng trình chiếu" : "Tự động chuyển"}
                    aria-label={
                      rotate ? "Tạm dừng trình chiếu" : "Tự động chuyển ảnh"
                    }
                    onClick={() => setRotate((r) => !r)}
                  >
                    <Icon name={rotate ? "pause" : "play"} />
                  </button>
                </div>
              ) : null}
            </div>
          </article>

          <aside className="nct-chart-card">
            <div className="nct-chart-head">
              <div>
                <b>BXH Thịnh hành</b>
                <small className="sub">Top 5 nhiều lượt nghe nhất</small>
              </div>
              <button
                type="button"
                className="link"
                onClick={() => jumpTo("browse")}
              >
                Tất cả
              </button>
            </div>

            {topChart.length ? (
              <div className="nct-chart-list">
                {topChart.map((t, i) => {
                  const isPlaying = introSongId === t.id && introPlaying;
                  const isCurrent = introSongId === t.id;
                  return (
                    <div
                      key={t.id}
                      className={`nct-chart-row ${isCurrent ? "active" : ""}`.trim()}
                    >
                      <span className={`nct-rank-num rank-${i + 1}`}>
                        {i + 1}
                      </span>
                      <Artwork item={t} />
                      <button
                        type="button"
                        className="grow intro-chart-meta"
                        onClick={() => openProfile("song/" + t.id)}
                      >
                        <b className="cut">{t.name}</b>
                        <small className="sub cut">{artistName(t)}</small>
                      </button>
                      <span className="nct-chart-plays">{num(t.plays)}</span>
                      <button
                        type="button"
                        className="nct-play-dot"
                        aria-pressed={isPlaying}
                        aria-label={`${isPlaying ? "Tạm dừng" : "Nghe thử"} ${t.name}`}
                        onClick={() => {
                          if (t.id === introSongId) void toggleSample(t.id);
                          else startIntroQueue("top5", topChart, t.id);
                        }}
                      >
                        <Icon name={isPlaying ? "pause" : "play"} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState message="Đang tải bảng xếp hạng bài hát." />
            )}
          </aside>
        </section>

        {/* 2. Chủ đề & Thể loại (theo mẫu Showcase đồng bộ toàn hệ thống) */}
        {genreCatalog.length > 0 ? (
          <section
            className="listen-section intro-genre-section"
            aria-labelledby="genre-heading"
          >
            <div className="intro-section-head">
              <h2 id="genre-heading">Chủ đề &amp; Thể loại</h2>
            </div>
            <GenreShowcaseGrid
              genres={genreCatalog}
              onSelectGenre={(g) => openProfile(genreSelectionKey(g))}
            />
          </section>
        ) : null}

        {/* 3. Danh sách bài hát (Thịnh hành / Mới phát hành / Tìm kiếm) */}
        <section
          className="browse"
          id="browse"
          aria-labelledby="record-heading"
        >
          <div className="record-top">
            <h2
              id="record-heading"
              aria-live="polite"
              tabIndex={-1}
              hidden={!lookup.trim() && !genreFilter}
            >
              {genreFilter
                ? `Thể loại · ${genreFilter} (${matchingSongs.length})`
                : `Kết quả tìm kiếm (${matchingSongs.length})`}
            </h2>

            {!lookup.trim() && !genreFilter ? (
              <div
                className="record-modes"
                role="group"
                aria-label="Chọn danh sách bài hát"
              >
                <button
                  type="button"
                  aria-pressed={listMode === "trending"}
                  onClick={() => {
                    setListMode("trending");
                    setGenreFilter("");
                    setExpanded(false);
                  }}
                >
                  Đang thịnh hành
                </button>
                <button
                  type="button"
                  aria-pressed={listMode === "latest"}
                  onClick={() => {
                    setListMode("latest");
                    setGenreFilter("");
                    setExpanded(false);
                  }}
                >
                  Mới phát hành
                </button>
              </div>
            ) : (
              <button type="button" className="link" onClick={resetLookup}>
                Xem tất cả bài hát
              </button>
            )}

            {showNavArrows ? (
              <div className="record-nav">
                <button
                  type="button"
                  className="icon-btn"
                  title="Xem các bài trước"
                  aria-label="Xem các bài trước"
                  disabled={!canScrollPrev}
                  onClick={() =>
                    recordsRef.current?.scrollBy({
                      left: -(recordsRef.current.clientWidth * 0.82),
                      behavior: scrollType(),
                    })
                  }
                >
                  <Icon name="chevron" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Xem các bài tiếp theo"
                  aria-label="Xem các bài tiếp theo"
                  disabled={!canScrollNext}
                  onClick={() =>
                    recordsRef.current?.scrollBy({
                      left: recordsRef.current.clientWidth * 0.82,
                      behavior: scrollType(),
                    })
                  }
                >
                  <Icon name="chevron" />
                </button>
              </div>
            ) : null}
          </div>

          <div
            className={`records ${allExpanded ? "all" : ""}`.trim()}
            id="records"
            ref={recordsRef}
            aria-label="Danh sách bài hát"
            role="group"
            onScroll={updateRecordEdges}
          >
            {matchingSongs.map((song) => {
              const playing = introPlaying && introSongId === song.id;
              return (
                <article
                  key={song.id}
                  className={`nct-release-card record ${playing ? "is-playing" : ""}`.trim()}
                >
                  <button
                    type="button"
                    className="nct-release-art intro-art-trigger"
                    aria-pressed={playing}
                    aria-label={`${playing ? "Tạm dừng" : "Nghe thử"} ${song.name} · ${artistName(song)}`}
                    onClick={() => {
                      if (song.id === introSongId) void toggleSample(song.id);
                      else startIntroQueue("browse", matchingSongs, song.id);
                    }}
                  >
                    <Artwork item={song} />
                    <span className="nct-release-play" aria-hidden="true">
                      <Icon name={playing ? "pause" : "play"} />
                    </span>
                  </button>
                  <div className="intro-card-head">
                    <button
                      type="button"
                      className="nct-release-title cut"
                      onClick={() => openProfile("song/" + song.id)}
                    >
                      {song.name}
                    </button>
                    {song.isPremium ? (
                      <TierPill tone="lime">PRO</TierPill>
                    ) : null}
                  </div>
                  <small className="sub cut">
                    {artistName(song)}
                    {listMode === "latest" && !lookup.trim() && song.created
                      ? ` · ${formatDate(song.created)}`
                      : ""}
                  </small>
                </article>
              );
            })}
          </div>

          {!matchingSongs.length ? (
            <p className="no-results" role="status">
              {lookup.trim()
                ? `Không tìm thấy “${lookup.trim()}”. Hãy thử tên nghệ sĩ, bài hát hoặc thể loại khác.`
                : genreFilter
                  ? `Chưa có bài hát thuộc thể loại ${genreFilter}.`
                  : "Chưa có bài hát được phát hành."}
            </p>
          ) : null}

          {!lookup.trim() &&
          !genreFilter &&
          matchingSongs.length > 0 &&
          (expanded || showNavArrows) ? (
            <button
              type="button"
              className="btn browse-more"
              aria-controls="records"
              aria-expanded={expanded}
              onClick={() => {
                const next = !expanded;
                setExpanded(next);
                if (!next)
                  document
                    .getElementById("browse")
                    ?.scrollIntoView({ behavior: scrollType() });
              }}
            >
              {expanded ? "Thu gọn" : "Xem thêm bài hát"}
            </button>
          ) : null}
        </section>

        {/* 4. Playlist chọn lọc */}
        {activeMix && songs.length > 0 ? (
          <section
            className="listen-section"
            id="playlists"
            aria-labelledby="playlist-heading"
          >
            <div className="intro-section-head">
              <h2 id="playlist-heading">Playlist chọn lọc</h2>
              <button
                type="button"
                className="link"
                onClick={() => openProfile("list/" + activeMix.id)}
              >
                Xem chi tiết
              </button>
            </div>
            <div id="mix-feature">
              <div className="mix-visual">
                <Artwork item={activeMix} />
                <div className="mix-copy">
                  <TierPill tone="lime">
                    {activeMixPublisher
                      ? `NHÀ PHÁT HÀNH · ${activeMixPublisher.name.toUpperCase()}`
                      : "PLAYLIST CHỌN LỌC"}
                  </TierPill>
                  <h3>{activeMix.name}</h3>
                  <p>
                    {Array.from(new Set(mixSongs.map(artistName).filter(Boolean))).join(
                      " · ",
                    ) || "Playlist tuyển chọn trên GrandSoniq."}
                  </p>
                  <div className="tools" style={{ marginTop: 18 }}>
                    <button
                      type="button"
                      className="btn primary play-set"
                      disabled={!mixSongs.length}
                      aria-pressed={mixPlaying}
                      onClick={() => {
                        if (!mixSongs.length) return;
                        const same =
                          mixKey === introContext &&
                          mixSongs.some((t) => t.id === introSongId);
                        startIntroQueue(
                          mixKey,
                          mixSongs,
                          same ? introSongId : mixSongs[0].id,
                        );
                      }}
                    >
                      <Icon name={mixPlaying ? "pause" : "play"} />
                      <span>{mixPlaying ? "Tạm dừng" : "Phát playlist"}</span>
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => openProfile("list/" + activeMix.id)}
                    >
                      Chi tiết
                    </button>
                  </div>
                </div>
              </div>
              <div className="mix-tracks">
                {mixSongs.length ? (
                  <>
                    {mixSongs.slice(0, 5).map((song, i) => {
                      const playing = introSongId === song.id && introPlaying;
                      return (
                        <div
                          key={song.id}
                          className={`mix-song ${playing ? "active" : ""}`.trim()}
                        >
                          <span className="mix-order">
                            {String(i + 1).padStart(2, "0")}
                          </span>
                          <Artwork item={song} />
                          <button
                            type="button"
                            className="grow mix-song-info"
                            onClick={() => openProfile("song/" + song.id)}
                          >
                            <strong className="cut">{song.name}</strong>
                            <small className="cut">{artistName(song)}</small>
                          </button>
                          <span className="mix-length">
                            {formatTime(song.duration || 24)}
                          </span>
                          <button
                            type="button"
                            className="line-play"
                            aria-pressed={playing}
                            aria-label={`${playing ? "Tạm dừng" : "Nghe thử"} ${song.name} · ${artistName(song)}`}
                            onClick={() =>
                              startIntroQueue(mixKey, mixSongs, song.id)
                            }
                          >
                            <Icon name={playing ? "pause" : "play"} />
                          </button>
                        </div>
                      );
                    })}
                    {mixSongs.length > 5 ? (
                      <div className="mix-tracks-more">
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => openProfile("list/" + activeMix.id)}
                        >
                          <span>Xem thêm</span>
                          <Icon name="arrow" />
                        </button>
                      </div>
                    ) : null}
                  </>
                ) : (
                  <EmptyState message="Playlist này chưa có bài hát nào." />
                )}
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

        {/* 5. Nghệ sĩ nổi bật (đồng bộ pub-roster-grid & InitialAvatar) */}
        {performers.length > 0 ? (
          <section
            className="listen-section"
            id="performers"
            aria-labelledby="performers-heading"
          >
            <div className="intro-section-head">
              <h2 id="performers-heading">Nghệ sĩ nổi bật</h2>
            </div>
            <div className="pub-roster-grid">
              {performers.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className="pub-artist-card"
                  onClick={() => openProfile("artist/" + a.id)}
                >
                  <div className="pub-artist-avatar">
                    <InitialAvatar name={a.name} src={a.cover} size={96} />
                  </div>
                  <div className="pub-artist-name-row">
                    <h3 className="cut">{a.name}</h3>
                    {a.verified ? (
                      <span
                        className="pub-verified-dot"
                        title="Nghệ sĩ đã xác minh"
                      >
                        <Icon name="check" />
                      </span>
                    ) : null}
                  </div>
                  <small className="sub">Nghệ sĩ</small>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {/* 6. Album mới phát hành */}
        {albums.length > 0 ? (
          <section
            className="listen-section"
            id="new-albums"
            aria-labelledby="albums-heading"
          >
            <div className="intro-section-head">
              <h2 id="albums-heading">Album mới phát hành</h2>
            </div>
            <div className="nct-release-grid">
              {albums.map((a) => (
                <article key={a.id} className="nct-release-card">
                  <button
                    type="button"
                    className="nct-release-art intro-art-trigger"
                    aria-label={`Xem album ${a.name}`}
                    onClick={() => openProfile("album/" + a.id)}
                  >
                    <Artwork item={a} />
                  </button>
                  <button
                    type="button"
                    className="nct-release-title cut"
                    onClick={() => openProfile("album/" + a.id)}
                  >
                    {a.name}
                  </button>
                  <small className="sub cut">{artistName(a)} · Album</small>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </div>

      <WaveDeck onInspectSong={(sid) => openProfile("song/" + sid)} />

      <IntroFooter
        onJump={jumpTo}
        onBrowseMode={(mode) => {
          setListMode(mode);
          setExpanded(false);
          setGenreFilter("");
          setLookup("");
          document
            .getElementById("browse")
            ?.scrollIntoView({ behavior: scrollType() });
        }}
        onBrowseGenre={(genre) => {
          setLookup("");
          setGenreFilter("");
          openProfile(genreSelectionKey(resolveGenreEntry(data.genres, { name: genre })));
        }}
      />
    </div>
  );
}
