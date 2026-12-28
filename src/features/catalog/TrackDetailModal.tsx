import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary } from '@/auth/permissions';
import { Artwork, PlayArt } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { StatusTag, TierPill } from '@/components/StatusTag';
import { isPlayable } from '@/lib/trend';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { formatDate, formatTime, num } from '@/lib/format';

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

function formatLyricsLines(raw: string): Array<{ time: string; text: string }> {
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const match = line.match(/^\[(\d{1,2}:\d{2})(?:\.\d+)?\]\s*(.*)$/);
      if (match) {
        return { time: match[1], text: match[2].trim() };
      }
      return { time: '', text: line.trim() };
    })
    .filter((entry) => entry.text.length > 0);
}

const CREDIT_ROLE_META: Record<string, { label: string; tone: '' | 'lime' | 'info' | 'bad' | 'warn' }> = {
  main: { label: 'Nghệ sĩ chính', tone: 'lime' },
  featured: { label: 'Hợp tác', tone: '' },
  composer: { label: 'Nhạc sĩ', tone: '' },
  producer: { label: 'Nhà sản xuất', tone: '' },
};

export function TrackDetailModal({
  trackId,
  onClose,
  onEdit,
}: {
  trackId: string | null;
  onClose: () => void;
  onEdit: (id: string) => void;
}) {
  const { role, activeArtistId, activePublisherId, activeUserId } = useAuth();
  const { data, artistName, companyName, reviewTrack, toggleFavorite, submitArtistReport } = useDemoStore();
  const { currentSongId, playerPlaying, playTrack, stopPlayer, pausePlayer } = useAudio();

  const [decision, setDecision] = useState<'approve' | 'reject' | 'remove' | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'info' | 'songs' | 'video' | 'lyrics'>('info');

  const track = trackId ? data.tracks.find((t) => t.id === trackId) : undefined;
  const closeAll = () => {
    setDecision(null);
    setReportOpen(false);
    setNote('');
    setError('');
    setTab('info');
    onClose();
  };

  if (!track) {
    return <DialogModal open={false} title="" onClose={closeAll} children={null} />;
  }

  if (decision) {
    const label = decision === 'approve' ? 'Duyệt phát hành' : decision === 'reject' ? 'Từ chối' : 'Gỡ nội dung';

    const submitDecision = (e: React.FormEvent) => {
      e.preventDefault();
      setError('');
      const trimmed = note.trim();
      if (decision !== 'approve' && !trimmed) {
        setError('Hãy nhập đầy đủ nội dung bắt buộc.');
        return;
      }
      if (decision === 'approve') {
        const comp = data.companies.find((c) => c.id === track.publisher);
        if (comp && !comp.active) {
          setError('Đơn vị phát hành đang bị đình chỉ.');
          return;
        }
      }
      reviewTrack(track.id, decision, trimmed, role);
      if (currentSongId === track.id) stopPlayer();
      closeAll();
    };

    return (
      <DialogModal open={!!trackId} title={label} onClose={closeAll}>
        <form onSubmit={submitDecision}>
          <div className="form-grid">
            <div className="song-info">
              <Artwork item={track} />
              <span>
                {track.name} · {artistName(track)}
              </span>
            </div>
            <label className="field">
              {decision === 'approve' ? 'Ghi chú (tùy chọn)' : 'Lý do'}
              <textarea
                maxLength={400}
                required={decision !== 'approve'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setDecision(null)}>
              Hủy
            </button>
            <button type="submit" className={`btn ${decision === 'approve' ? 'primary' : 'danger'}`}>
              {label}
            </button>
          </div>
        </form>
      </DialogModal>
    );
  }

  if (reportOpen) {
    const submitPubReport = (e: React.FormEvent) => {
      e.preventDefault();
      setError('');
      const trimmed = note.trim();
      if (!trimmed) {
        setError('Hãy nhập lý do cần nhà phát hành chỉnh sửa.');
        return;
      }
      submitArtistReport(track.id, trimmed, role);
      closeAll();
    };
    return (
      <DialogModal open={!!trackId} title="Báo cáo chỉnh sửa tới nhà phát hành" onClose={closeAll}>
        <form onSubmit={submitPubReport}>
          <div className="form-grid">
            <div className="song-info">
              <Artwork item={track} />
              <span>
                {track.name} · {companyName(track) || 'Nhà phát hành'}
              </span>
            </div>
            <label className="field">
              Lý do / nội dung cần chỉnh sửa
              <textarea
                maxLength={400}
                required
                placeholder="Ví dụ: Cập nhật lời bài hát, sửa tên nghệ sĩ hợp tác, thay ảnh bìa..."
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setReportOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Gửi yêu cầu
            </button>
          </div>
        </form>
      </DialogModal>
    );
  }

  const s = accessSummary(role);
  const ownsAsArtist = role === 'artist' && track.artist === activeArtistId;
  // Nghệ sĩ chỉ được CHỈNH SỬA tác phẩm do chính mình tự phát hành (không có publisher_id quản lý)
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
    (role === 'admin' || (role === 'editor' && !isOwnEditorWork)) &&
    track.status === 'pending';
  const canRemove =
    (role === 'admin' || (role === 'editor' && !isOwnEditorWork)) &&
    track.status === 'approved';
  const canListen =
    !s.isAdminOnly &&
    !s.isLocked &&
    isPlayable(track) &&
    (Boolean(track.audio) || track.id.startsWith('t'));
  const isPlaying = playerPlaying && currentSongId === track.id;
  const isFav = data.favorites.includes(track.id);
  const canFav = !s.isRestrictedDiscoveryLibrary && !s.isLocked && track.status === 'approved';

  const isStaffMod = role === 'editor' || role === 'admin';
  const hasVideo = Boolean(track.canvasUrl || track.mvUrl);
  const hasLyricsText = Boolean(track.lyrics && track.lyrics.trim());
  const albumTracks =
    track.kind === 'Album'
      ? track.songs
          .map((sid) => data.tracks.find((x) => x.id === sid))
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
      : [];
  const hasAlbumSongs = track.kind === 'Album' && albumTracks.length > 0;
  const mvEmbedUrl = track.mvUrl ? toYouTubeEmbedUrl(track.mvUrl) : null;
  const lyricsLines = hasLyricsText ? formatLyricsLines(track.lyrics || '') : [];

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
      roleLabel: meta.label,
      tone: meta.tone,
    };
  });

  const showReviewNote = Boolean(track.note) && (track.status !== 'approved' || isStaffMod);
  const pubDisplay = track.publisher
    ? isStaffMod
      ? `${companyName(track) || 'Chưa rõ'} (${track.publisher})`
      : companyName(track) || '—'
    : 'Nghệ sĩ tự phát hành';

  const submitterName = track.submittedByUid
    ? data.users.find((u) => u.id === track.submittedByUid)?.name || 'Tài khoản'
    : '';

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

  const activeTab =
    tab === 'songs' && !hasAlbumSongs
      ? 'info'
      : tab === 'video' && !hasVideo
        ? 'info'
        : tab === 'lyrics' && !hasLyricsText
          ? 'info'
          : tab;

  const artistOwnershipHint =
    role === 'artist'
      ? isSelfReleasedByArtist
        ? 'Bài hát do bạn tự phát hành — bạn có thể chỉnh sửa trực tiếp.'
        : canReportToPublisher
          ? 'Tác phẩm do nhà phát hành quản lý — bạn có thể nghe thử và gửi yêu cầu chỉnh sửa tới nhà phát hành.'
          : 'Bạn đang nghe tác phẩm của nghệ sĩ khác (chế độ chỉ đọc).'
      : '';

  return (
    <DialogModal open={!!trackId} title={track.kind} onClose={closeAll}>
      {/* Hero Header */}
      <div className="track-hero">
        <div className="track-hero-art">
          <Artwork item={track} />
        </div>
        <div className="track-hero-body">
          <div className="track-hero-pills">
            <StatusTag code={track.status} />
            <TierPill>{track.genre}</TierPill>
            {track.isPremium ? <TierPill tone="lime">PREMIUM</TierPill> : null}
          </div>
          <h2>{track.name}</h2>
          <p className="sub">{artistName(track)}</p>
          <div className="track-stats">
            {track.kind === 'Bài hát' ? (
              <span>
                <Icon name="clock" />
                {track.duration && track.duration > 0 ? formatTime(track.duration) : 'Chưa rõ'}
              </span>
            ) : (
              <span>
                <Icon name="disc" />
                {albumTracks.length} bài hát
              </span>
            )}
            <span>
              <Icon name="headphones" />
              {num(track.plays)} lượt nghe
            </span>
            <span>
              <Icon name="calendar" />
              {formatDate(track.created)}
            </span>
          </div>
        </div>
        {canListen ? (
          <button
            type="button"
            className="btn primary track-hero-play"
            id="case-play"
            aria-label={isPlaying ? 'Tạm dừng' : 'Nghe nhạc'}
            onClick={() => void playTrack(track.id, role)}
          >
            <Icon name={isPlaying ? 'pause' : 'play'} />
            {isPlaying ? 'Tạm dừng' : 'Phát'}
          </button>
        ) : null}
      </div>

      {artistOwnershipHint ? (
        <div className="track-owner-notice">
          <span>{artistOwnershipHint}</span>
        </div>
      ) : null}

      {/* Tabs */}
      {hasAlbumSongs || hasVideo || hasLyricsText ? (
        <div className="track-tabs" role="tablist" aria-label="Chi tiết bản phát hành">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'info'}
            className={activeTab === 'info' ? 'active' : ''}
            onClick={() => setTab('info')}
          >
            Thông tin
          </button>
          {hasAlbumSongs ? (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'songs'}
              className={activeTab === 'songs' ? 'active' : ''}
              onClick={() => setTab('songs')}
            >
              Danh sách bài ({albumTracks.length})
            </button>
          ) : null}
          {hasVideo ? (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'video'}
              className={activeTab === 'video' ? 'active' : ''}
              onClick={() => setTab('video')}
            >
              Video {track.mvUrl && track.canvasUrl ? '(MV & Canvas)' : track.mvUrl ? '(MV)' : '(Canvas)'}
            </button>
          ) : null}
          {hasLyricsText ? (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'lyrics'}
              className={activeTab === 'lyrics' ? 'active' : ''}
              onClick={() => setTab('lyrics')}
            >
              Lời bài hát
            </button>
          ) : null}
        </div>
      ) : null}

      {/* Tab Content */}
      {activeTab === 'info' ? (
        <div className="track-sections">
          <section className="track-section">
            <h4>Người thực hiện &amp; Phát hành</h4>
            <div className="track-kv">
              <span className="sub">Đơn vị phát hành</span>
              <b>{pubDisplay}</b>
            </div>
            {isStaffMod && track.submittedByUid ? (
              <div className="track-kv">
                <span className="sub">Người gửi duyệt</span>
                <b>
                  {submitterName} <small className="sub">({track.submittedByUid})</small>
                </b>
              </div>
            ) : null}
            {isStaffMod ? (
              <div className="track-kv">
                <span className="sub">Mã nội bộ</span>
                <b>{track.id}</b>
              </div>
            ) : null}
            <div className="credit-chip-list">
              {creditItems.length ? (
                creditItems.map((c) => (
                  <div key={c.id} className="credit-chip">
                    <div className="credit-chip-main">
                      <b>{c.name}</b>
                      {isStaffMod ? <small className="sub">{c.artistId}</small> : null}
                    </div>
                    <TierPill tone={c.tone}>{c.roleLabel}</TierPill>
                  </div>
                ))
              ) : (
                <span className="sub">Chưa cập nhật nghệ sĩ.</span>
              )}
            </div>
          </section>

          {track.kind === 'Bài hát' ? (
            <section className="track-section">
              <h4>Chất lượng &amp; Nội dung đính kèm</h4>
              <div className="media-flag-list">
                {tierFlags.map((f) => (
                  <span key={f.label} className={`media-flag ${f.active ? 'on' : ''}`}>
                    {f.active ? <Icon name="check" /> : null}
                    {f.label}
                  </span>
                ))}
              </div>
              <div className="media-flag-list">
                {mediaFlags.map((f) => (
                  <span key={f.label} className={`media-flag ${f.active ? 'on' : ''}`}>
                    {f.active ? <Icon name="check" /> : null}
                    {f.label}
                  </span>
                ))}
              </div>
            </section>
          ) : null}

          {showReviewNote || (isStaffMod && track.reviewer) ? (
            <section className="track-section">
              <h4>Kiểm duyệt</h4>
              {isStaffMod && track.reviewer ? (
                <div className="track-kv">
                  <span className="sub">Người kiểm duyệt</span>
                  <b>{track.reviewer}</b>
                </div>
              ) : null}
              {showReviewNote && track.note ? (
                <div className="track-kv">
                  <span className="sub">Ý kiến kiểm duyệt</span>
                  <b>{track.note}</b>
                </div>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : activeTab === 'songs' ? (
        <div className="album-track-list">
          {albumTracks.map((st, idx) => (
            <div key={st.id} className="album-track-row">
              <span className="album-track-idx">{idx + 1}</span>
              <PlayArt item={st} role={role} />
              <div className="grow">
                <b className="cut">{st.name}</b>
                <small className="sub cut">{artistName(st)}</small>
              </div>
              <small className="sub">
                {st.duration && st.duration > 0 ? formatTime(st.duration) : '—'}
              </small>
            </div>
          ))}
        </div>
      ) : activeTab === 'video' ? (
        <div className="track-video-panel">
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
          {track.canvasUrl ? (
            <div className="video-block">
              <h4>Video Canvas</h4>
              <video className="canvas-preview" controls loop muted playsInline autoPlay src={track.canvasUrl} />
            </div>
          ) : null}
        </div>
      ) : (
        <div className="lyrics-box">
          {lyricsLines.map((line, idx) => (
            <p key={idx}>
              {line.time ? <span className="lyric-time">{line.time}</span> : null}
              <span>{line.text}</span>
            </p>
          ))}
        </div>
      )}

      {/* Footer Actions */}
      <div className="modal-actions">
        {isOwnEditorWork && track.status === 'pending' ? (
          <small className="sub" style={{ marginRight: 'auto' }}>
            Không thể tự kiểm duyệt tác phẩm do chính bạn đăng hoặc quản lý.
          </small>
        ) : null}
        {canFav ? (
          <button type="button" className="btn" onClick={() => toggleFavorite(track.id, role)}>
            {isFav ? 'Bỏ yêu thích' : 'Yêu thích'}
          </button>
        ) : null}
        {canReportToPublisher ? (
          <button
            type="button"
            className="btn"
            onClick={() => {
              setNote('');
              setError('');
              setReportOpen(true);
            }}
          >
            <Icon name="report" />
            Báo cáo NPH chỉnh sửa
          </button>
        ) : null}
        {canEdit ? (
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              closeAll();
              onEdit(track.id);
            }}
          >
            <Icon name="edit" />
            {track.status === 'ready' && role === 'publisher' ? 'Kiểm tra và gửi duyệt' : 'Chỉnh sửa'}
          </button>
        ) : null}
        {canRemove ? (
          <button type="button" className="btn danger" onClick={() => setDecision('remove')}>
            Gỡ nội dung
          </button>
        ) : null}
        {canReview ? (
          <>
            <button type="button" className="btn danger" onClick={() => setDecision('reject')}>
              Từ chối
            </button>
            <button type="button" className="btn primary" onClick={() => setDecision('approve')}>
              Duyệt phát hành
            </button>
          </>
        ) : null}
      </div>
    </DialogModal>
  );
}
