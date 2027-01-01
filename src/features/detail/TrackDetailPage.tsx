import { useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary } from '@/auth/permissions';
import { Artwork, InitialAvatar } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, SectionBlock, StatusTag, TierPill } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import { ShareSongModal } from '@/features/player/ShareSongModal';
import { formatTime, num } from '@/lib/format';
import { toGenreDetailTarget } from '@/lib/genres';
import { isPlayable } from '@/lib/trend';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';

function toYouTubeEmbedUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) {
      const id = parsed.pathname.replace(/^\/+/, '');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (parsed.hostname.includes('youtube.com')) {
      const id = parsed.searchParams.get('v');
      if (id) return `https://www.youtube.com/embed/${id}`;
      if (parsed.pathname.startsWith('/embed/')) return url;
    }
  } catch {
    return null;
  }
  return null;
}

function parseLyrics(raw?: string): Array<{ timeSec: number | null; time: string; text: string }> {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const match = line.match(/^\[(\d{1,2}):(\d{2})(?:\.\d+)?\]\s*(.*)$/);
      if (match) {
        return {
          timeSec: Number(match[1]) * 60 + Number(match[2]),
          time: `${match[1]}:${match[2]}`,
          text: match[3].trim(),
        };
      }
      return { timeSec: null, time: '', text: line.trim() };
    })
    .filter((entry) => entry.text.length > 0);
}

const CREDIT_ROLE_META: Record<string, { label: string; tone: '' | 'lime' | 'info' | 'bad' | 'warn' }> = {
  main: { label: 'Nghệ sĩ chính', tone: 'lime' },
  featured: { label: 'Hợp tác', tone: '' },
  composer: { label: 'Nhạc sĩ', tone: '' },
  producer: { label: 'Nhà sản xuất', tone: '' },
};

/**
 * Trang chi tiết Bài hát / Album dạng full-page (tuyệt đối KHÔNG dùng modal).
 */
export function TrackDetailPage({
  trackId,
  onBack,
  onEdit,
  onOpenDetail,
}: {
  trackId: string;
  onBack: () => void;
  onEdit: (id: string) => void;
  onOpenDetail: (target: DetailTarget) => void;
}) {
  const { role, activeArtistId, activePublisherId, activeUserId } = useAuth();
  const {
    data,
    artistName,
    companyName,
    reviewTrack,
    toggleFavorite,
    addSongToPlaylist,
    submitArtistReport,
  } = useDemoStore();
  const {
    currentSongId,
    playerPlaying,
    playerCurrentTime,
    playerDuration,
    playTrack,
    seekTrack,
    stopPlayer,
    pausePlayer,
  } = useAudio();

  const [actionPanel, setActionPanel] = useState<'none' | 'approve' | 'reject' | 'remove' | 'report' | 'playlist'>('none');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [shareOpen, setShareOpen] = useState(false);

  const track = data.tracks.find((t) => t.id === trackId);

  const albumTracks = useMemo(() => {
    if (!track || track.kind !== 'Album') return [];
    return track.songs
      .map((sid) => data.tracks.find((x) => x.id === sid))
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
  }, [data.tracks, track]);

  const lyricsLines = useMemo(() => parseLyrics(track?.lyrics), [track?.lyrics]);

  if (!track) {
    return (
      <div className="detail-page">
        <button type="button" className="btn small detail-back-btn" onClick={onBack}>
          <Icon name="arrow" />
          Quay lại
        </button>
        <EmptyState message="Không tìm thấy bài hát hoặc album này." />
      </div>
    );
  }

  const s = accessSummary(role);
  const isStaffMod = role === 'editor' || role === 'admin';
  const ownsAsArtist = role === 'artist' && track.artist === activeArtistId;
  const isSelfReleasedByArtist =
    ownsAsArtist &&
    !track.publisher &&
    (!track.submittedByUid || !activeUserId || track.submittedByUid === activeUserId);
  const ownsAsPublisher = role === 'publisher' && track.publisher === activePublisherId;
  const canReportToPublisher = ownsAsArtist && Boolean(track.publisher);
  const isOwnEditorWork =
    role === 'editor' &&
    Boolean(
      (activeUserId && track.submittedByUid === activeUserId) ||
        (activePublisherId && track.publisher === activePublisherId) ||
        (activeArtistId && track.artist === activeArtistId)
    );
  const canEdit =
    role === 'admin' ||
    (role === 'editor' && !isOwnEditorWork) ||
    isSelfReleasedByArtist ||
    ownsAsPublisher;
  const canReview =
    (role === 'admin' || (role === 'editor' && !isOwnEditorWork)) && track.status === 'pending';
  const canRemove =
    (role === 'admin' || (role === 'editor' && !isOwnEditorWork)) && track.status === 'approved';
  const canListen =
    !s.isLocked &&
    (track.kind === 'Album'
      ? albumTracks.some((t) => isPlayable(t))
      : isPlayable(track) &&
        (Boolean(track.audio) ||
          Boolean(track.audioUrls?.high) ||
          Boolean(track.audioUrls?.normal) ||
          Boolean(track.audioUrls?.lossless) ||
          track.id.startsWith('t')));
  const isPlaying =
    track.kind === 'Album'
      ? albumTracks.some((t) => t.id === currentSongId && playerPlaying)
      : playerPlaying && currentSongId === track.id;
  const isFav = data.favorites.includes(track.id);
  const canFav = !s.isRestrictedDiscoveryLibrary && !s.isLocked && track.status === 'approved';

  const hasVideo = Boolean(track.canvasUrl || track.mvUrl);
  const hasLyricsText = lyricsLines.length > 0;
  const mvEmbedUrl = track.mvUrl ? toYouTubeEmbedUrl(track.mvUrl) : null;
  const publisherObj = track.publisher ? data.companies.find((c) => c.id === track.publisher) : undefined;
  const primaryArtistObj = data.artists.find((a) => a.id === track.artist);

  const highestQuality =
    track.audioTiers?.lossless || track.audioUrls?.lossless
      ? 'Lossless FLAC'
      : track.audioTiers?.high || track.audioUrls?.high || (!track.audioTiers && track.audio)
        ? '320 kbps'
        : '128 kbps';

  const creditItems = (track.credits && track.credits.length > 0
    ? track.credits
    : track.artist
      ? [{ artistId: track.artist, role: 'main' as const, position: 0 }]
      : []
  ).map((c) => {
    const artistObj = data.artists.find((a) => a.id === c.artistId);
    const meta = CREDIT_ROLE_META[c.role] || CREDIT_ROLE_META.main;
    return {
      id: `${c.artistId}-${c.role}-${c.position ?? 0}`,
      artistId: c.artistId,
      name: artistObj?.name || (isStaffMod ? c.artistId : 'Nghệ sĩ'),
      avatarUrl: artistObj?.cover || undefined,
      roleLabel: meta.label,
      tone: meta.tone,
    };
  });

  const tierFlags = [
    { label: '128 kbps', active: Boolean(track.audioTiers?.normal || track.audioUrls?.normal) },
    { label: '320 kbps', active: Boolean(track.audioTiers?.high || track.audioUrls?.high || (!track.audioTiers && track.audio)) },
    { label: 'FLAC Lossless', active: Boolean(track.audioTiers?.lossless || track.audioUrls?.lossless) },
  ];

  const mediaFlags = [
    { label: 'Canvas', active: Boolean(track.canvasUrl || track.hasCanvas) },
    { label: 'MV', active: Boolean(track.mvUrl) },
    { label: 'Lời LRC', active: Boolean(hasLyricsText || track.hasLyrics) },
  ];

  const duration = track.id === currentSongId && playerDuration > 0 ? playerDuration : track.duration || 24;
  const elapsed = track.id === currentSongId ? Math.min(playerCurrentTime, duration) : 0;

  let activeLyricIdx = -1;
  for (let i = 0; i < lyricsLines.length; i++) {
    const sec = lyricsLines[i].timeSec;
    if (sec !== null && elapsed >= sec) activeLyricIdx = i;
  }

  const handlePrimaryPlay = () => {
    if (track.kind === 'Album') {
      const firstPlayable = albumTracks.find((t) => isPlayable(t));
      if (firstPlayable) void playTrack(firstPlayable.id, role);
      return;
    }
    void playTrack(track.id, role);
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (actionPanel !== 'approve' && actionPanel !== 'reject' && actionPanel !== 'remove') return;
    setError('');
    const trimmed = note.trim();
    if (actionPanel !== 'approve' && !trimmed) {
      setError('Hãy nhập lý do bắt buộc.');
      return;
    }
    if (actionPanel === 'approve' && publisherObj && !publisherObj.active) {
      setError('Đơn vị phát hành đang bị đình chỉ.');
      return;
    }
    reviewTrack(track.id, actionPanel, trimmed, role);
    if (currentSongId === track.id) stopPlayer();
    setActionPanel('none');
    setNote('');
  };

  const handleReportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const trimmed = note.trim();
    if (!trimmed) {
      setError('Hãy nhập nội dung cần nhà phát hành chỉnh sửa.');
      return;
    }
    submitArtistReport(track.id, trimmed, role);
    setActionPanel('none');
    setNote('');
  };

  return (
    <div className="detail-page">
      {canEdit ? (
        <div className="detail-top-bar" style={{ justifyContent: 'flex-end' }}>
          <div className="tools">
            <button type="button" className="btn small" onClick={() => onEdit(track.id)}>
              <Icon name="edit" />
              {track.status === 'ready' && role === 'publisher' ? 'Kiểm tra & gửi duyệt' : 'Chỉnh sửa'}
            </button>
          </div>
        </div>
      ) : null}

      {/* Full-page Hero Banner */}
      <section className="dp-hero">
        <div className="dp-hero-art">
          <Artwork item={track} />
        </div>
        <div className="dp-hero-copy">
          <div className="track-hero-pills">
            <TierPill tone="lime">{track.kind.toUpperCase()}</TierPill>
            <StatusTag code={track.status} />
            {track.genre ? (
              <button
                type="button"
                className="tier-pill tier-pill-link"
                onClick={() =>
                  onOpenDetail(toGenreDetailTarget({ id: track.genreId, name: track.genre }))
                }
              >
                {track.genre}
              </button>
            ) : null}
            {track.isPremium ? <TierPill tone="lime">PREMIUM</TierPill> : null}
          </div>
          <h1>{track.name}</h1>
          <div className="dp-hero-artist-row">
            {primaryArtistObj ? (
              <button
                type="button"
                className="dp-inline-link"
                onClick={() => onOpenDetail({ type: 'artist', id: primaryArtistObj.id })}
              >
                <InitialAvatar name={primaryArtistObj.name} src={primaryArtistObj.cover} size={28} />
                <b>{artistName(track)}</b>
              </button>
            ) : (
              <b>{artistName(track)}</b>
            )}
            {publisherObj ? (
              <>
                <span className="sub">·</span>
                <button
                  type="button"
                  className="link"
                  onClick={() => onOpenDetail({ type: 'publisher', id: publisherObj.id })}
                >
                  {publisherObj.name}
                </button>
              </>
            ) : null}
          </div>

          <div className="dp-hero-actions">
            {canListen ? (
              <button type="button" className="btn primary dp-play-cta" onClick={handlePrimaryPlay}>
                <Icon name={isPlaying ? 'pause' : 'play'} />
                {isPlaying ? 'Tạm dừng' : track.kind === 'Album' ? 'Phát album' : 'Phát ngay'}
              </button>
            ) : null}
            {canFav ? (
              <>
                <button type="button" className="btn" onClick={() => toggleFavorite(track.id, role)}>
                  <Icon name="heart" />
                  {isFav ? 'Bỏ yêu thích' : 'Yêu thích'}
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => setActionPanel((v) => (v === 'playlist' ? 'none' : 'playlist'))}
                >
                  <Icon name="plus" />
                  Thêm vào playlist
                </button>
              </>
            ) : null}
            <button type="button" className="btn" onClick={() => setShareOpen(true)}>
              <Icon name="share" />
              Chia sẻ
            </button>
            {canReportToPublisher ? (
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setNote('');
                  setError('');
                  setActionPanel((v) => (v === 'report' ? 'none' : 'report'));
                }}
              >
                <Icon name="report" />
                Báo cáo NPH
              </button>
            ) : null}
            {canRemove ? (
              <button
                type="button"
                className="btn danger"
                onClick={() => {
                  setNote('');
                  setError('');
                  setActionPanel('remove');
                }}
              >
                Gỡ nội dung
              </button>
            ) : null}
            {canReview ? (
              <>
                <button
                  type="button"
                  className="btn danger"
                  onClick={() => {
                    setNote('');
                    setError('');
                    setActionPanel('reject');
                  }}
                >
                  Từ chối
                </button>
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    setNote('');
                    setError('');
                    setActionPanel('approve');
                  }}
                >
                  Duyệt phát hành
                </button>
              </>
            ) : null}
          </div>
        </div>
      </section>

      {/* Inline Action Panels (no modals!) */}
      {actionPanel === 'playlist' ? (
        <section className="dp-inline-panel">
          <h3>Thêm &ldquo;{track.name}&rdquo; vào playlist</h3>
          {data.userPlaylists.length ? (
            <div className="sp-pl-picker">
              {data.userPlaylists.map((pl) => {
                const alreadyIn = pl.songs.includes(track.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    className="sp-pl-option"
                    disabled={alreadyIn}
                    onClick={() => {
                      addSongToPlaylist(pl.id, track.id, role);
                      setActionPanel('none');
                    }}
                  >
                    <div className="grow">
                      <b className="cut">{pl.name}</b>
                      <small className="sub">{pl.songs.length} bài hát</small>
                    </div>
                    <span className="sub">{alreadyIn ? 'Đã có' : 'Thêm'}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="sub">Bạn chưa có playlist nào. Hãy tạo playlist trong mục Thư viện.</p>
          )}
          <div className="tools">
            <button type="button" className="btn small" onClick={() => setActionPanel('none')}>
              Đóng
            </button>
          </div>
        </section>
      ) : null}

      {actionPanel === 'approve' || actionPanel === 'reject' || actionPanel === 'remove' ? (
        <form className="dp-inline-panel" onSubmit={handleReviewSubmit}>
          <h3>
            {actionPanel === 'approve'
              ? 'Duyệt phát hành'
              : actionPanel === 'reject'
                ? 'Từ chối phát hành'
                : 'Gỡ nội dung'}
          </h3>
          <label className="field">
            {actionPanel === 'approve' ? 'Ghi chú (tùy chọn)' : 'Lý do (bắt buộc)'}
            <textarea
              maxLength={400}
              required={actionPanel !== 'approve'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          {error ? <p className="error" role="alert">{error}</p> : null}
          <div className="tools">
            <button type="button" className="btn small" onClick={() => setActionPanel('none')}>
              Hủy
            </button>
            <button type="submit" className={`btn small ${actionPanel === 'approve' ? 'primary' : 'danger'}`}>
              Xác nhận
            </button>
          </div>
        </form>
      ) : null}

      {actionPanel === 'report' ? (
        <form className="dp-inline-panel" onSubmit={handleReportSubmit}>
          <h3>Gửi yêu cầu chỉnh sửa tới nhà phát hành</h3>
          <label className="field">
            Nội dung cần chỉnh sửa
            <textarea
              maxLength={400}
              required
              placeholder="Ví dụ: Cập nhật lời bài hát, sửa tên nghệ sĩ hợp tác, thay ảnh bìa..."
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          {error ? <p className="error" role="alert">{error}</p> : null}
          <div className="tools">
            <button type="button" className="btn small" onClick={() => setActionPanel('none')}>
              Hủy
            </button>
            <button type="submit" className="btn small primary">
              Gửi yêu cầu
            </button>
          </div>
        </form>
      ) : null}

      {/* KPI Strip */}
      <div className="track-kpi-strip" style={{ marginTop: 18 }}>
        <div className="track-kpi-item">
          <small>{track.kind === 'Bài hát' ? 'Thời lượng' : 'Số bài hát'}</small>
          <strong>
            {track.kind === 'Bài hát'
              ? track.duration && track.duration > 0
                ? formatTime(track.duration)
                : 'Chưa rõ'
              : `${albumTracks.length} bài`}
          </strong>
        </div>
        <div className="track-kpi-item">
          <small>Lượt nghe</small>
          <strong>{num(track.plays)}</strong>
        </div>
        <div className="track-kpi-item">
          <small>Chất lượng tối đa</small>
          <strong>{highestQuality}</strong>
        </div>
      </div>

      {/* Single Unified Info Flow: Tên -> Nghệ sĩ -> Canvas/MV -> Lời bài hát */}
      <div className="dp-single-flow">
        <div className="dp-info-grid">
          <section className="track-section">
            <h4>Nghệ sĩ &amp; Người thực hiện</h4>
            <div className="credit-chip-list">
              {creditItems.length ? (
                creditItems.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="credit-chip dp-credit-btn"
                    onClick={() => onOpenDetail({ type: 'artist', id: c.artistId })}
                  >
                    <div className="credit-chip-left">
                      <InitialAvatar name={c.name} src={c.avatarUrl} size={40} />
                      <div className="credit-chip-main">
                        <b>{c.name}</b>
                        {isStaffMod ? <small className="sub">{c.artistId}</small> : null}
                      </div>
                    </div>
                    <TierPill tone={c.tone}>{c.roleLabel}</TierPill>
                  </button>
                ))
              ) : (
                <span className="sub">Chưa cập nhật nghệ sĩ.</span>
              )}
            </div>
          </section>

          <section className="track-section">
            <h4>Phát hành &amp; Chất lượng</h4>
            <div className="track-kv">
              <span className="sub">Đơn vị phát hành</span>
              {publisherObj ? (
                <button
                  type="button"
                  className="link"
                  onClick={() => onOpenDetail({ type: 'publisher', id: publisherObj.id })}
                >
                  {companyName(track)}
                </button>
              ) : (
                <b>Nghệ sĩ tự phát hành</b>
              )}
            </div>
            {track.kind === 'Bài hát' ? (
              <>
                <div className="dp-flag-group">
                  <span className="dp-flag-label">Chất lượng âm thanh</span>
                  <div className="media-flag-list">
                    {tierFlags.map((f) => (
                      <span key={f.label} className={`media-flag ${f.active ? 'on' : ''}`}>
                        {f.active ? <Icon name="check" /> : null}
                        {f.label}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="dp-flag-group">
                  <span className="dp-flag-label">Nội dung đính kèm</span>
                  <div className="media-flag-list">
                    {mediaFlags.map((f) => (
                      <span key={f.label} className={`media-flag ${f.active ? 'on' : ''}`}>
                        {f.active ? <Icon name="check" /> : null}
                        {f.label}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            ) : null}
            {isStaffMod && track.reviewer ? (
              <div className="track-kv">
                <span className="sub">Người kiểm duyệt</span>
                <b>{track.reviewer}</b>
              </div>
            ) : null}
            {track.note && (track.status !== 'approved' || isStaffMod) ? (
              <div className="track-kv">
                <span className="sub">Ý kiến kiểm duyệt</span>
                <b>{track.note}</b>
              </div>
            ) : null}
          </section>
        </div>

        {track.kind === 'Album' ? (
          <SectionBlock title="Danh sách bài hát trong album" count={albumTracks.length}>
            <TrackListTable
              tracks={albumTracks}
              onInspectTrack={(sid) => onOpenDetail({ type: 'song', id: sid })}
              emptyMessage="Album chưa có bài hát nào."
            />
          </SectionBlock>
        ) : null}

        {track.kind === 'Bài hát' ? (
          <section className="track-section" style={{ marginTop: 16 }}>
            <h4>Video Canvas &amp; MV</h4>
            {hasVideo ? (
              <div className="track-video-panel">
                {track.canvasUrl ? (
                  <div className="video-block">
                    <h4>Video Canvas</h4>
                    <video className="canvas-preview" controls loop muted playsInline autoPlay src={track.canvasUrl} />
                  </div>
                ) : null}
                {track.mvUrl ? (
                  <div className="video-block">
                    <h4>Video MV</h4>
                    {mvEmbedUrl ? (
                      <iframe
                        className="video-embed"
                        src={mvEmbedUrl}
                        title={`MV ${track.name}`}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : (
                      <video className="video-player" controls playsInline src={track.mvUrl} onPlay={pausePlayer} />
                    )}
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="sub" style={{ margin: 0 }}>Chưa có video Canvas hoặc MV.</p>
            )}
          </section>
        ) : null}

        {track.kind === 'Bài hát' ? (
          <section className="track-section" style={{ marginTop: 16 }}>
            <h4>Lời bài hát</h4>
            {hasLyricsText ? (
              <div className="kp-lyrics" style={{ maxHeight: 480 }}>
                {lyricsLines.map((line, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`kp-lyric-line ${idx === activeLyricIdx ? 'active' : ''}`}
                    onClick={() => {
                      if (line.timeSec !== null && duration > 0) {
                        seekTrack(Math.min(Math.max(line.timeSec / duration, 0), 1), track);
                      }
                    }}
                  >
                    {line.time ? <span className="lyric-time">{line.time}</span> : null}
                    <span>{line.text}</span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="sub" style={{ margin: 0 }}>Bài hát này chưa có lời.</p>
            )}
          </section>
        ) : null}
      </div>

      <ShareSongModal open={shareOpen} track={track} onClose={() => setShareOpen(false)} />
    </div>
  );
}
