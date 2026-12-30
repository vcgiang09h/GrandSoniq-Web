import { resolveGuestPreviewSeconds } from "@/auth/permissions";
import { Artwork, InitialAvatar } from "@/components/Artwork";
import { Icon } from "@/components/Icons";
import { TierPill } from "@/components/StatusTag";
import { IntroFooter } from "@/features/intro/IntroFooter";
import { IntroHeader } from "@/features/intro/IntroHeader";
import { formatDate, formatTime, norm, num } from "@/lib/format";
import {
  genreSelectionKey,
  parseGenreSelectionKey,
  resolveGenreCatalog,
  resolveGenreEntry,
} from "@/lib/genres";
import { isPublicPublisherPlaylist } from "@/lib/repositories/converters";
import type { Artist, EditorialList, Track } from "@/lib/types";
import { useAudio } from "@/lib/useAudio";
import { useDemoStore } from "@/lib/useDemoStore";

function parsePlainLyrics(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => line.replace(/^\[\d{1,2}:\d{2}(?:\.\d+)?\]\s*/, "").trim())
    .filter(Boolean);
}

export function IntroDetailPage({
  selectionKey,
  songs,
  albums,
  searchValue,
  hasPlaylists,
  hasPerformers,
  onSearchChange,
  onSearchSubmit,
  onSearchClear,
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
  searchValue: string;
  hasPlaylists: boolean;
  hasPerformers: boolean;
  onSearchChange: (v: string) => void;
  onSearchSubmit: () => void;
  onSearchClear: () => void;
  onBack: () => void;
  onOpenProfile: (key: string) => void;
  onGoHome: () => void;
  onJumpSection: (id: string) => void;
  onOpenLogin: () => void;
  onBrowseMode: (mode: "trending" | "latest") => void;
  onBrowseGenre: (genre: string) => void;
}) {
  const { data, activeUid, artistName, visibleLists, publishedSongs } =
    useDemoStore();
  const {
    introSongId,
    introPlaying,
    introContext,
    startIntroQueue,
    toggleSample,
  } = useAudio();

  const [type, id] = selectionKey.split("/");
  const isArtist = type === "artist";
  const isPlaylist = type === "list";
  const isSong = type === "song";
  const isGenre = type === "genre";
  const previewSeconds = resolveGuestPreviewSeconds(data.plans);

  const genreLookup = isGenre ? parseGenreSelectionKey(id || "") : "";
  const genreEntry = isGenre
    ? resolveGenreEntry(data.genres, { id: genreLookup, name: genreLookup })
    : null;
  const genreCatalogItem = isGenre
    ? resolveGenreCatalog(
        data.genres,
        publishedSongs(),
        data.artists,
      ).find(
        (g) =>
          norm(g.id) === norm(genreEntry?.id) ||
          norm(g.name) === norm(genreEntry?.name),
      )
    : undefined;

  const item: Artist | Track | EditorialList | undefined = isArtist
    ? data.artists.find((a) => a.id === id)
    : isPlaylist
      ? visibleLists().find(
          (l) => l.id === id && isPublicPublisherPlaylist(l, data.companies),
        )
      : isGenre
        ? undefined
        : data.tracks.find((t) => t.id === id);

  const renderHeader = () => (
    <IntroHeader
      searchValue={searchValue}
      onSearchChange={onSearchChange}
      onSearchSubmit={onSearchSubmit}
      onSearchClear={onSearchClear}
      onGoHome={onGoHome}
      onJumpSection={onJumpSection}
      hasPlaylists={hasPlaylists}
      hasPerformers={hasPerformers}
    />
  );

  if (!item && !isGenre) {
    return (
      <div className="intro-detail-shell">
        {renderHeader()}
        <div className="intro-detail-body">
          <div className="detail-top-bar">
            <button
              type="button"
              className="btn small detail-back-btn"
              onClick={onBack}
            >
              <Icon name="arrow" />
              Quay lại
            </button>
          </div>
          <p className="no-results">
            Không tìm thấy nội dung này hoặc nội dung chưa được phát hành.
          </p>
        </div>
        <IntroFooter
          hasPlaylists={hasPlaylists}
          onJump={onJumpSection}
          onBrowseMode={onBrowseMode}
          onBrowseGenre={onBrowseGenre}
        />
      </div>
    );
  }

  const songItem = isSong ? (item as Track) : null;
  const artistObj = isArtist
    ? (item as Artist)
    : !isPlaylist && !isGenre
      ? data.artists.find((a) => a.id === (item as Track).artist)
      : undefined;
  const genres = [...new Set(songs.map((t) => t.genre).filter(Boolean))];
  const totalDuration = songs.reduce((sum, s) => sum + (s.duration || 24), 0);
  const totalPlays = songs.reduce((sum, s) => sum + (Number(s.plays) || 0), 0);
  const isCurrentPlaying = isSong && item
    ? introSongId === item.id && introPlaying
    : introContext === selectionKey && introPlaying;
  const ctaTitle = isSong
    ? !activeUid
      ? `Nghe thử ${previewSeconds}s`
      : "Phát ngay"
    : isArtist
      ? "Nghe ngay"
      : isPlaylist
        ? "Phát playlist"
        : isGenre
          ? "Phát tất cả"
          : "Phát album";
  const artistAlbums = isArtist && item
    ? albums.filter((alb) => alb.artist === item.id)
    : [];
  const lyricsLines = songItem ? parsePlainLyrics(songItem.lyrics) : [];
  const typeLabel = isArtist
    ? "Nghệ sĩ"
    : isPlaylist
      ? "Playlist"
      : isGenre
        ? "Thể loại"
        : isSong
          ? "Bài hát"
          : "Album";
  const heroTitle = isGenre ? genreEntry?.name || genreLookup : item?.name || "";
  const genreArtwork = genreCatalogItem?.coverArtwork ?? {
    art: songs[0]?.art ?? 0,
    cover: songs[0]?.cover ?? null,
    name: heroTitle,
  };

  const handlePlayAll = () => {
    if (isSong && songItem) {
      if (songItem.id === introSongId) void toggleSample(songItem.id);
      else startIntroQueue(selectionKey, [songItem], songItem.id);
      return;
    }
    if (!songs.length) return;
    if (isCurrentPlaying) {
      void toggleSample(introSongId);
      return;
    }
    const same =
      selectionKey === introContext && songs.some((t) => t.id === introSongId);
    startIntroQueue(selectionKey, songs, same ? introSongId : songs[0].id);
  };

  return (
    <div className="intro-detail-shell">
      {renderHeader()}

      <main className="intro-detail-body">
        <div className="detail-top-bar">
          <button
            type="button"
            className="btn small detail-back-btn"
            onClick={onBack}
          >
            <Icon name="arrow" />
            Quay lại
          </button>
          <span className="sub">{`Trang ${typeLabel.toLowerCase()}`}</span>
        </div>

        <section
          className={`intro-detail-hero ${isArtist || isGenre ? "is-artist" : ""}`}
        >
          <div className={`intro-detail-art ${isArtist || isGenre ? "round" : ""}`}>
            {isArtist && item ? (
              <InitialAvatar
                name={(item as Artist).name}
                src={(item as Artist).cover}
                size={188}
              />
            ) : isGenre ? (
              <Artwork item={genreArtwork} />
            ) : item ? (
              <Artwork item={item} />
            ) : null}
          </div>
          <div className="intro-detail-copy">
            <div className="pub-hero-badges">
              <TierPill tone="lime">{typeLabel.toUpperCase()}</TierPill>
              {isArtist && item && (item as Artist).verified ? (
                <TierPill tone="lime">
                  <Icon name="check" /> Đã xác minh
                </TierPill>
              ) : null}
              {!isArtist && !isPlaylist && !isGenre && item && (item as Track).genre ? (
                <button
                  type="button"
                  className="tier-pill tier-pill-link"
                  onClick={() =>
                    onOpenProfile(
                      genreSelectionKey({
                        id: (item as Track).genreId,
                        name: (item as Track).genre,
                      }),
                    )
                  }
                >
                  {(item as Track).genre}
                </button>
              ) : null}
              {isArtist && genres.length > 0
                ? genres.slice(0, 4).map((g) => (
                    <button
                      key={g}
                      type="button"
                      className="tier-pill tier-pill-link"
                      onClick={() => onOpenProfile(genreSelectionKey({ name: g }))}
                    >
                      {g}
                    </button>
                  ))
                : null}
              {!activeUid ? (
                <TierPill>Nghe thử {previewSeconds} giây</TierPill>
              ) : null}
            </div>

            <h1>{heroTitle}</h1>

            {isArtist && item ? (
              <p className="intro-detail-desc">
                {(item as Artist).bio ||
                  genres.join(" · ") ||
                  "Nghệ sĩ trên GrandSoniq."}
              </p>
            ) : isPlaylist ? (
              <p className="intro-detail-desc">
                Playlist chọn lọc trên GrandSoniq.
              </p>
            ) : isGenre ? (
              <p className="intro-detail-desc">
                Danh sách bài hát thuộc thể loại {heroTitle} trên GrandSoniq.
              </p>
            ) : item ? (
              <div className="intro-detail-meta">
                {artistObj ? (
                  <button
                    type="button"
                    className="dp-inline-link"
                    onClick={() => onOpenProfile("artist/" + artistObj.id)}
                  >
                    {artistObj.name}
                  </button>
                ) : (
                  <span>{artistName(item as Track)}</span>
                )}
                {(item as Track).created ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{formatDate((item as Track).created)}</span>
                  </>
                ) : null}
              </div>
            ) : null}

            <div className="intro-detail-stats">
              {isSong && songItem ? (
                <>
                  <span>
                    <strong>{formatTime(songItem.duration || 24)}</strong> thời
                    lượng
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    <strong>{num(songItem.plays)}</strong> lượt nghe
                  </span>
                </>
              ) : (
                <>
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
                </>
              )}
            </div>

            <div className="dp-hero-actions">
              <button
                type="button"
                className="btn primary dp-play-cta"
                disabled={!isSong && !songs.length}
                aria-pressed={isCurrentPlaying}
                onClick={handlePlayAll}
              >
                <Icon name={isCurrentPlaying ? "pause" : "play"} />
                <span>{isCurrentPlaying ? "Tạm dừng" : ctaTitle}</span>
              </button>
              {!activeUid ? (
                <button type="button" className="btn" onClick={onOpenLogin}>
                  Đăng nhập nghe trọn vẹn
                </button>
              ) : null}
            </div>
          </div>
        </section>

        {isSong ? (
          <section
            className="intro-detail-section"
            aria-labelledby="intro-song-lyrics-heading"
          >
            <div className="intro-detail-section-head">
              <h2 id="intro-song-lyrics-heading">Lời bài hát</h2>
              {!activeUid ? (
                <span className="sub">
                  Khách chưa đăng nhập nghe thử {previewSeconds} giây đầu
                </span>
              ) : null}
            </div>
            {lyricsLines.length ? (
              <div className="intro-detail-tracks intro-lyrics-box">
                {lyricsLines.map((line, idx) => (
                  <p key={idx} className="intro-lyric-line">
                    {line}
                  </p>
                ))}
              </div>
            ) : (
              <p className="no-results">Bài hát này chưa có lời.</p>
            )}
          </section>
        ) : (
          <section
            className="intro-detail-section"
            aria-labelledby="intro-detail-tracks-heading"
          >
            <div className="intro-detail-section-head">
              <h2 id="intro-detail-tracks-heading">Danh sách bài hát</h2>
              <span className="sub">{songs.length} bài</span>
            </div>

            {songs.length ? (
              <div className="intro-detail-tracks">
                {songs.map((song, i) => {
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
                        onClick={() => onOpenProfile("song/" + song.id)}
                      >
                        <strong className="cut">{song.name}</strong>
                        <small className="cut">{artistName(song)}</small>
                      </button>
                      {!isGenre && song.genre ? (
                        <button
                          type="button"
                          className="mix-length mix-genre-link"
                          onClick={() =>
                            onOpenProfile(
                              genreSelectionKey({
                                id: song.genreId,
                                name: song.genre,
                              }),
                            )
                          }
                        >
                          {song.genre}
                        </button>
                      ) : (
                        <span className="mix-length">{song.genre || ""}</span>
                      )}
                      <span className="mix-length">
                        {formatTime(song.duration || 24)}
                      </span>
                      <button
                        type="button"
                        className="line-play"
                        aria-pressed={playing}
                        aria-label={`${playing ? "Tạm dừng" : "Nghe thử"} ${song.name} · ${artistName(song)}`}
                        onClick={() => {
                          if (song.id === introSongId)
                            void toggleSample(song.id);
                          else startIntroQueue(selectionKey, songs, song.id);
                        }}
                      >
                        <Icon name={playing ? "pause" : "play"} />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="no-results">Chưa có bài hát được phát hành.</p>
            )}
          </section>
        )}

        {artistAlbums.length > 0 ? (
          <section
            className="intro-detail-section"
            aria-labelledby="intro-artist-albums-heading"
          >
            <div className="intro-detail-section-head">
              <h2 id="intro-artist-albums-heading">Album phát hành</h2>
              <span className="sub">{artistAlbums.length} album</span>
            </div>
            <div className="nct-release-grid">
              {artistAlbums.map((alb) => (
                <article key={alb.id} className="nct-release-card">
                  <button
                    type="button"
                    className="nct-release-art intro-art-trigger"
                    aria-label={`Xem album ${alb.name}`}
                    onClick={() => onOpenProfile("album/" + alb.id)}
                  >
                    <Artwork item={alb} />
                  </button>
                  <button
                    type="button"
                    className="nct-release-title cut"
                    onClick={() => onOpenProfile("album/" + alb.id)}
                  >
                    {alb.name}
                  </button>
                  <small className="sub cut">{formatDate(alb.created)}</small>
                </article>
              ))}
            </div>
          </section>
        ) : null}
      </main>

      <IntroFooter
        hasPlaylists={hasPlaylists}
        onJump={onJumpSection}
        onBrowseMode={onBrowseMode}
        onBrowseGenre={onBrowseGenre}
      />
    </div>
  );
}
