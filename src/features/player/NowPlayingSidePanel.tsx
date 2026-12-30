import { useEffect, useMemo, useRef, useState } from 'react';
import { capPreviewDuration } from '@/auth/permissions';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, TierPill } from '@/components/StatusTag';
import { ShareSongModal } from '@/features/player/ShareSongModal';
import { formatTime, num } from '@/lib/format';
import { toGenreDetailTarget } from '@/lib/genres';
import { isRealImageUrl } from '@/lib/repositories/converters';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';
import type { Track } from '@/lib/types';

interface ParsedLine {
  timeSec: number | null;
  text: string;
}

function parseSyncedLyrics(raw?: string): ParsedLine[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(/^\[(\d{1,2}):(\d{2})(?:\.\d+)?\]\s*(.*)$/);
      if (m) {
        return { timeSec: Number(m[1]) * 60 + Number(m[2]), text: m[3].trim() };
      }
      return { timeSec: null, text: line.trim() };
    })
    .filter((l) => l.text.length > 0);
}

/**
 * Màn hình bên (Right Side Panel) tham khảo giao diện Spotify:
 * Hiển thị video Canvas lặp (hoặc ảnh bìa + sóng nhạc), tên bài/nghệ sĩ,
 * khung xem trước Lời bài hát đồng bộ LRC click-to-seek, Bình luận & Hàng đợi tiếp theo.
 */
export function NowPlayingSidePanel({
  open,
  track,
  queueTracks,
  onClose,
  onOpenKaraoke,
  onInspectTrack,
  onOpenDetail,
}: {
  open: boolean;
  track: Track | undefined;
  queueTracks: Track[];
  onClose: () => void;
  onOpenKaraoke: () => void;
  onInspectTrack: (trackId: string) => void;
  onOpenDetail?: (target: DetailTarget) => void;
}) {
  const { role, activeArtistId } = useAuth();
  const { data, mediaURLs, artistName, toggleFavorite, toggleFollowArtist } = useDemoStore();
  const { currentSongId, playerPlaying, playerCurrentTime, playerDuration, playTrack, seekTrack } = useAudio();

  const [shareOpen, setShareOpen] = useState(false);
  const [canvasPaused, setCanvasPaused] = useState(false);
  const [coverFailed, setCoverFailed] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);

  const lyrics = useMemo(() => parseSyncedLyrics(track?.lyrics), [track?.lyrics]);

  const rawDuration = track && track.id === currentSongId && playerDuration > 0 ? playerDuration : track?.duration || 24;
  const duration = capPreviewDuration(rawDuration, role === 'guest', data.plans);
  const elapsed = track && track.id === currentSongId ? Math.min(playerCurrentTime, duration) : 0;
  const isPlaying = Boolean(track && track.id === currentSongId && playerPlaying);

  let activeLineIdx = 0;
  for (let i = 0; i < lyrics.length; i++) {
    const t = lyrics[i].timeSec;
    if (t !== null && elapsed >= t) activeLineIdx = i;
  }

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (canvasPaused || !isPlaying) {
      el.pause();
    } else {
      void el.play().catch(() => undefined);
    }
  }, [canvasPaused, isPlaying, track?.canvasUrl]);

  useEffect(() => {
    if (!open || !isPlaying) return;
    activeLineRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [activeLineIdx, isPlaying, open]);

  if (!open || !track) return null;

  const isFav = data.favorites.includes(track.id);
  const artistObj = data.artists.find((a) => a.id === track.artist);
  const hasRealCanvas = Boolean(track.canvasUrl);
  const hasLyrics = lyrics.length > 0;
  const nextTracks = queueTracks.filter((t) => t.id !== track.id).slice(0, 3);

  const rawCover =
    (track.cover && isRealImageUrl(track.cover) ? track.cover : '') ||
    (artistObj?.cover && isRealImageUrl(artistObj.cover) ? artistObj.cover : '');
  const resolvedCover = rawCover
    ? rawCover.startsWith('http://') || rawCover.startsWith('https://')
      ? rawCover
      : mediaURLs.get(rawCover) || ''
    : '';
  const showCoverImg = Boolean(resolvedCover) && coverFailed !== resolvedCover;

  const handleSeekSec = (sec: number) => {
    if (duration <= 0) return;
    seekTrack(Math.min(Math.max(sec / duration, 0), 1), track);
  };

  return (
    <>
      <button
        type="button"
        className="np-backdrop"
        aria-label="Đóng màn hình đang phát"
        onClick={onClose}
      />
      <aside id="now-playing-panel" aria-label="Canvas và lời bài hát">
        {/* Header */}
        <header className="np-head">
          <div className="np-head-title">
            {track.genre && onOpenDetail ? (
              <button
                type="button"
                className="sp-genre-link cut"
                onClick={() =>
                  onOpenDetail(toGenreDetailTarget({ id: track.genreId, name: track.genre }))
                }
              >
                {track.genre}
              </button>
            ) : (
              <span className="cut">{track.genre || 'Đang phát'}</span>
            )}
            {hasRealCanvas ? <TierPill tone="lime">CANVAS</TierPill> : null}
          </div>
          <div className="np-head-actions">
            <button
              type="button"
              className="icon-btn"
              title="Mở toàn màn hình Karaoke"
              aria-label="Mở toàn màn hình Karaoke"
              onClick={onOpenKaraoke}
            >
              <Icon name="outward" />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="Đóng bảng bên"
              aria-label="Đóng bảng bên"
              onClick={onClose}
            >
              <Icon name="close" />
            </button>
          </div>
        </header>

        <div className="np-scroll">
          {/* Canvas / Cover Visual Card (Spotify vertical card) */}
          <div className={`np-canvas-card ${hasRealCanvas ? 'has-video' : ''} ${isPlaying ? 'is-playing' : ''}`}>
            {hasRealCanvas ? (
              <>
                <video
                  ref={videoRef}
                  src={track.canvasUrl}
                  className="np-canvas-video"
                  autoPlay
                  loop
                  muted
                  playsInline
                />
                <button
                  type="button"
                  className="np-canvas-toggle"
                  aria-label={canvasPaused ? 'Phát video Canvas' : 'Tạm dừng video Canvas'}
                  onClick={() => setCanvasPaused((v) => !v)}
                >
                  <Icon name={canvasPaused ? 'play' : 'pause'} />
                  {canvasPaused ? 'Phát Canvas' : 'Đang lặp Canvas'}
                </button>
              </>
            ) : (
              <div className="np-art-wrap">
                {showCoverImg ? (
                  <img
                    src={resolvedCover}
                    alt={track.name}
                    className="np-cover-img"
                    referrerPolicy="no-referrer"
                    onError={() => setCoverFailed(resolvedCover)}
                  />
                ) : (
                  <div className="np-cover-fallback">
                    <Artwork item={track} />
                  </div>
                )}
                {isPlaying ? (
                  <div className="np-eq-bars" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                    <span />
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {/* Track Meta & Quick Actions */}
          <div className="np-meta-row">
            <div className="grow">
              <button
                type="button"
                className="np-track-title cut"
                onClick={() => onInspectTrack(track.id)}
              >
                {track.name}
              </button>
              <small className="sub cut">{artistName(track)}</small>
            </div>
            <div className="np-meta-actions">
              <button
                type="button"
                className={`icon-btn ${isFav ? 'np-fav-on' : ''}`}
                title={isFav ? 'Bỏ yêu thích' : 'Yêu thích'}
                aria-label={isFav ? 'Bỏ yêu thích' : 'Yêu thích'}
                onClick={() => toggleFavorite(track.id, role)}
              >
                <Icon name="heart" />
              </button>
              <button
                type="button"
                className="icon-btn"
                title="Chia sẻ bài hát"
                aria-label="Chia sẻ bài hát"
                onClick={() => setShareOpen(true)}
              >
                <Icon name="share" />
              </button>
            </div>
          </div>

          {/* Lyrics Preview Card (Spotify warm tinted card) */}
          <section className="np-card np-lyrics-card" aria-label="Xem trước lời bài hát">
            <div className="np-card-head">
              <b>Lời bài hát</b>
              <div className="np-card-links">
                <button type="button" className="np-text-btn" onClick={onOpenKaraoke}>
                  Mở rộng
                </button>
              </div>
            </div>

            {hasLyrics ? (
              <div className="np-lyrics-lines">
                {lyrics.map((line, idx) => {
                  const isActive = idx === activeLineIdx;
                  const isPast = idx < activeLineIdx;
                  return (
                    <button
                      key={idx}
                      ref={isActive ? activeLineRef : undefined}
                      type="button"
                      className={`np-lyric-line ${isActive ? 'active' : isPast ? 'past' : ''}`}
                      onClick={() => {
                        if (line.timeSec !== null) handleSeekSec(line.timeSec);
                      }}
                    >
                      {line.text}
                    </button>
                  );
                })}
              </div>
            ) : (
              <EmptyState message="Bài hát này chưa có lời." />
            )}
          </section>

          {/* Artist Credit Card */}
          <section className="np-card np-artist-card">
            <div className="np-card-head">
              <b>Nghệ sĩ</b>
              <div className="np-card-links">
                {artistObj &&
                role !== 'admin' &&
                role !== 'editor' &&
                role !== 'locked' &&
                role !== 'guest' &&
                !(role === 'artist' && artistObj.id === activeArtistId) ? (
                  <button
                    type="button"
                    className="np-text-btn"
                    onClick={() => toggleFollowArtist(artistObj.id, role, activeArtistId)}
                  >
                    {(data.followingArtistIds ?? []).includes(artistObj.id) ? 'Đang theo dõi' : 'Theo dõi'}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="np-text-btn"
                  onClick={() => {
                    if (artistObj && onOpenDetail) onOpenDetail({ type: 'artist', id: artistObj.id });
                    else onInspectTrack(track.id);
                  }}
                >
                  Chi tiết
                </button>
              </div>
            </div>
            <div className="np-artist-body">
              {artistObj ? <Artwork item={artistObj} /> : <Artwork item={track} />}
              <div className="grow">
                <button
                  type="button"
                  className="sp-genre-link cut"
                  style={{ fontWeight: 680 }}
                  onClick={() => {
                    if (artistObj && onOpenDetail) onOpenDetail({ type: 'artist', id: artistObj.id });
                    else onInspectTrack(track.id);
                  }}
                >
                  {artistName(track)}
                </button>
                <small className="sub">
                  {num(track.plays)} lượt nghe
                  {track.genre && onOpenDetail ? (
                    <>
                      {' · '}
                      <button
                        type="button"
                        className="sp-genre-link"
                        onClick={() =>
                          onOpenDetail(toGenreDetailTarget({ id: track.genreId, name: track.genre }))
                        }
                      >
                        {track.genre}
                      </button>
                    </>
                  ) : track.genre ? (
                    ` · ${track.genre}`
                  ) : null}
                </small>
              </div>
            </div>
            {artistObj?.bio ? <p className="np-artist-bio">{artistObj.bio}</p> : null}
          </section>

          {/* Next in Queue */}
          {nextTracks.length ? (
            <section className="np-card np-queue-card">
              <div className="np-card-head">
                <b>Tiếp theo trong hàng đợi</b>
              </div>
              <div className="np-next-list">
                {nextTracks.map((nt) => (
                  <button
                    key={nt.id}
                    type="button"
                    className="np-next-row"
                    onClick={() => void playTrack(nt.id, role)}
                  >
                    <Artwork item={nt} />
                    <div className="grow">
                      <b className="cut">{nt.name}</b>
                      <small className="sub cut">{artistName(nt)}</small>
                    </div>
                    <small className="sub">{nt.duration ? formatTime(nt.duration) : '—'}</small>
                  </button>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </aside>

      <ShareSongModal
        open={shareOpen}
        track={track}
        onClose={() => setShareOpen(false)}
      />
    </>
  );
}
