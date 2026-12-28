import { useEffect, useRef, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { formatTime, uid } from '@/lib/format';
import { isRemoteMediaUrl } from '@/lib/repositories/converters';
import type { AudioTierUrls, Track, TrackKind, TrackStatus } from '@/lib/types';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';

export function ReleaseFormModal({
  open,
  initialKind,
  editTrackId,
  onClose,
}: {
  open: boolean;
  initialKind?: TrackKind;
  editTrackId?: string;
  onClose: () => void;
}) {
  if (!open) return <DialogModal open={false} title="" onClose={onClose} children={null} />;
  return (
    <ReleaseFormInner
      key={`${initialKind ?? ''}-${editTrackId ?? ''}`}
      initialKind={initialKind}
      editTrackId={editTrackId}
      onClose={onClose}
    />
  );
}

function ReleaseFormInner({
  initialKind,
  editTrackId,
  onClose,
}: {
  initialKind?: TrackKind;
  editTrackId?: string;
  onClose: () => void;
}) {
  const { role, setFilter, setQuery, activeArtistId, activePublisherId, activeUserId } = useAuth();
  const { data, artistName, saveTrack, saveFiles } = useDemoStore();
  const { currentSongId, stopPlayer, pausePlayer } = useAudio();

  const existing = editTrackId ? data.tracks.find((t) => t.id === editTrackId) : undefined;
  const isStaffMod = role === 'editor' || role === 'admin';
  const draftKey = `grandsoniq_release_draft_${activeUserId || role}`;

  const [savedDraft] = useState<Record<string, unknown> | null>(() => {
    if (existing) return null;
    try {
      const raw = localStorage.getItem(draftKey);
      return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  });
  const [restoredDraft, setRestoredDraft] = useState(Boolean(savedDraft && savedDraft.name));

  const [kind, setKind] = useState<TrackKind | ''>(
    existing?.kind || initialKind || (savedDraft?.kind === 'Album' || savedDraft?.kind === 'Bài hát' ? savedDraft.kind : '')
  );
  const [name, setName] = useState(existing?.name || (typeof savedDraft?.name === 'string' ? savedDraft.name : ''));
  const [artist, setArtist] = useState(existing?.artist || (typeof savedDraft?.artist === 'string' && savedDraft.artist ? savedDraft.artist : activeArtistId));
  const [genreId, setGenreId] = useState(existing?.genreId || (typeof savedDraft?.genreId === 'string' && savedDraft.genreId ? savedDraft.genreId : data.genres[0]?.id || 'vpop'));
  const [genre, setGenre] = useState(existing?.genre || (typeof savedDraft?.genre === 'string' && savedDraft.genre ? savedDraft.genre : data.genres[0]?.name || 'V-Pop'));
  const [isPremium, setIsPremium] = useState(existing ? Boolean(existing.isPremium) : Boolean(savedDraft?.isPremium));
  const [selectedSongs, setSelectedSongs] = useState<string[]>(
    existing?.songs || (Array.isArray(savedDraft?.selectedSongs) ? savedDraft.selectedSongs.map(String) : [])
  );
  const [artIndex, setArtIndex] = useState(existing?.art ?? (typeof savedDraft?.artIndex === 'number' ? savedDraft.artIndex : 0));
  const [status, setStatus] = useState<TrackStatus>(
    existing ? existing.status : isStaffMod ? 'approved' : (savedDraft?.status === 'pending' ? 'pending' : 'draft')
  );

  const [coverUrl, setCoverUrl] = useState(
    existing?.cover && isRemoteMediaUrl(existing.cover)
      ? existing.cover
      : typeof savedDraft?.coverUrl === 'string'
        ? savedDraft.coverUrl
        : ''
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState('');

  // Đồng bộ đầy đủ 3 mức chất lượng (`song_audio_tiers`: normal 128k / high 320k / lossless FLAC)
  const initialNormal = existing?.audioUrls?.normal || (!existing && typeof savedDraft?.normalUrl === 'string' ? savedDraft.normalUrl : '');
  const initialHigh =
    existing?.audioUrls?.high ||
    (!initialNormal && !existing?.audioUrls?.lossless && existing?.audio && isRemoteMediaUrl(existing.audio)
      ? existing.audio
      : !existing && typeof savedDraft?.highUrl === 'string'
        ? savedDraft.highUrl
        : '');
  const initialLossless = existing?.audioUrls?.lossless || (!existing && typeof savedDraft?.losslessUrl === 'string' ? savedDraft.losslessUrl : '');

  const [normalUrl, setNormalUrl] = useState(initialNormal);
  const [highUrl, setHighUrl] = useState(initialHigh);
  const [losslessUrl, setLosslessUrl] = useState(initialLossless);
  const [uploadTier, setUploadTier] = useState<'normal' | 'high' | 'lossless'>('high');
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreview, setAudioPreview] = useState('');
  const [durationSec, setDurationSec] = useState<number>(
    existing?.duration ? Math.round(existing.duration) : typeof savedDraft?.durationSec === 'number' ? savedDraft.durationSec : 0
  );

  const [canvasUrl, setCanvasUrl] = useState(existing?.canvasUrl || (!existing && typeof savedDraft?.canvasUrl === 'string' ? savedDraft.canvasUrl : ''));
  const [canvasFile, setCanvasFile] = useState<File | null>(null);
  const [canvasPreview, setCanvasPreview] = useState('');

  const [mvUrl, setMvUrl] = useState(existing?.mvUrl || (!existing && typeof savedDraft?.mvUrl === 'string' ? savedDraft.mvUrl : ''));
  const [lyrics, setLyrics] = useState(existing?.lyrics || (!existing && typeof savedDraft?.lyrics === 'string' ? savedDraft.lyrics : ''));

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Sticky draft auto-save vào localStorage khi tạo bản phát hành mới
  useEffect(() => {
    if (existing) return;
    const hasContent = Boolean(
      name.trim() || normalUrl.trim() || highUrl.trim() || losslessUrl.trim() || canvasUrl.trim() || mvUrl.trim() || lyrics.trim() || coverUrl.trim() || selectedSongs.length
    );
    if (!hasContent) return;
    try {
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          kind,
          name,
          artist,
          genreId,
          genre,
          isPremium,
          selectedSongs,
          artIndex,
          status,
          coverUrl,
          normalUrl,
          highUrl,
          losslessUrl,
          durationSec,
          canvasUrl,
          mvUrl,
          lyrics,
        })
      );
    } catch {
      // Ignore storage quota / restriction
    }
  }, [
    artIndex,
    artist,
    canvasUrl,
    coverUrl,
    draftKey,
    durationSec,
    existing,
    genre,
    genreId,
    highUrl,
    isPremium,
    kind,
    losslessUrl,
    lyrics,
    mvUrl,
    name,
    normalUrl,
    selectedSongs,
    status,
  ]);

  const clearDraft = () => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // Ignore
    }
    setRestoredDraft(false);
    setName('');
    setNormalUrl('');
    setHighUrl('');
    setLosslessUrl('');
    setCanvasUrl('');
    setMvUrl('');
    setLyrics('');
    setCoverUrl('');
    setSelectedSongs([]);
    setDurationSec(0);
    setIsPremium(false);
  };

  useEffect(() => {
    return () => {
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      if (audioPreview) URL.revokeObjectURL(audioPreview);
      if (canvasPreview) URL.revokeObjectURL(canvasPreview);
    };
  }, [audioPreview, canvasPreview, coverPreview]);

  if (!kind) {
    return (
      <DialogModal open={true} title="Tạo bản phát hành" onClose={onClose}>
        <div className="split">
          <button type="button" className="btn primary" onClick={() => setKind('Bài hát')}>
            <Icon name="music" />
            Bài hát
          </button>
          <button type="button" className="btn" onClick={() => setKind('Album')}>
            <Icon name="disc" />
            Album
          </button>
        </div>
      </DialogModal>
    );
  }

  const isAlbum = kind === 'Album';
  const isArtist = role === 'artist';
  const publisherId = existing?.publisher || activePublisherId;
  const ownArtist = data.artists.find((a) => a.id === activeArtistId) || data.artists[0];
  const people = isArtist ? (ownArtist ? [ownArtist] : []) : data.artists;
  const availableSongs = data.tracks.filter(
    (t) =>
      t.kind === 'Bài hát' &&
      (t.status === 'approved' || t.id === existing?.id || selectedSongs.includes(t.id)) &&
      (!isArtist || t.artist === activeArtistId)
  );

  const previewAudioSrc = audioPreview || highUrl.trim() || normalUrl.trim() || losslessUrl.trim();

  const handleAudioMetadata = () => {
    const dur = audioRef.current?.duration;
    if (dur && Number.isFinite(dur) && dur > 0) {
      setDurationSec(Math.round(dur));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);

    try {
      const trimmedName = name.trim();
      const trimmedGenre = genre.trim();
      if (!trimmedName || !trimmedGenre) throw new Error('Hãy nhập đầy đủ nội dung bắt buộc.');

      const comp = data.companies.find((c) => c.id === publisherId);
      if (status !== 'draft' && comp && !comp.active && !isStaffMod) {
        throw new Error('Nhà phát hành đang bị đình chỉ. Bạn có thể lưu bản nháp.');
      }

      const files: Array<[string, File]> = [];
      let nextCover: string | null = coverUrl.trim()
        ? coverUrl.trim()
        : existing && artIndex === existing.art
          ? (existing.cover ?? null)
          : null;

      let nextNormal = normalUrl.trim() || undefined;
      let nextHigh = highUrl.trim() || undefined;
      let nextLossless = losslessUrl.trim() || undefined;
      let nextFileName = existing?.fileName;
      let nextDuration = durationSec > 0 ? durationSec : existing?.duration;
      let nextCanvas: string | undefined = canvasUrl.trim() || undefined;
      const nextMv: string | undefined = mvUrl.trim() || undefined;

      if (isAlbum) {
        if (status !== 'draft' && !selectedSongs.length) {
          throw new Error('Chọn bài hát cho album trước khi gửi.');
        }
      } else {
        if (audioFile) {
          if (audioFile.size > 70 * 1024 * 1024) throw new Error('Chọn tệp âm thanh dưới 70 MB.');
          const measuredDur = audioRef.current?.duration;
          if (measuredDur && Number.isFinite(measuredDur) && measuredDur > 0) {
            nextDuration = Math.round(measuredDur);
          }
          const key = uid();
          nextFileName = audioFile.name;
          files.push([key, audioFile]);
          if (uploadTier === 'normal') nextNormal = key;
          else if (uploadTier === 'lossless') nextLossless = key;
          else nextHigh = key;
        } else if (!nextNormal && !nextHigh && !nextLossless && !existing?.audio && status !== 'draft') {
          throw new Error('Cần ít nhất 1 link âm thanh (128k / 320k / FLAC) hoặc tệp tải lên.');
        }

        if (canvasFile) {
          if (canvasFile.size > 50 * 1024 * 1024) throw new Error('Chọn video Canvas dưới 50 MB.');
          const key = uid();
          nextCanvas = key;
          files.push([key, canvasFile]);
        }
      }

      if (coverFile) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(coverFile.type) || coverFile.size > 12 * 1024 * 1024) {
          throw new Error('Chọn ảnh JPG, PNG hoặc WebP dưới 12 MB.');
        }
        try {
          const bitmap = await createImageBitmap(coverFile);
          bitmap.close();
        } catch {
          throw new Error('Tệp ảnh không đọc được.');
        }
        const key = uid();
        nextCover = key;
        files.push([key, coverFile]);
      }

      const remoteUrls = await saveFiles(files);
      const resolveUrl = (val?: string) => (val ? (remoteUrls.get(val) ?? val) : undefined);

      const resolvedCover = nextCover ? (remoteUrls.get(nextCover) ?? nextCover) : null;
      const resolvedNormal = resolveUrl(nextNormal);
      const resolvedHigh = resolveUrl(nextHigh);
      const resolvedLossless = resolveUrl(nextLossless);
      const resolvedCanvas = resolveUrl(nextCanvas);

      const audioUrlsObj: AudioTierUrls = {
        ...(resolvedNormal ? { normal: resolvedNormal } : {}),
        ...(resolvedHigh ? { high: resolvedHigh } : {}),
        ...(resolvedLossless ? { lossless: resolvedLossless } : {}),
      };
      const primaryAudio = resolvedHigh || resolvedNormal || resolvedLossless || existing?.audio;

      const selectedArtistObj = data.artists.find((a) => a.id === artist);
      const nextTrack: Track = {
        ...(existing ?? {
          id: `${isAlbum ? 'alb' : 'song'}_${uid()}`,
          kind,
          plays: 0,
          publisher: publisherId,
          songs: [],
          submittedByUid: activeUserId,
        }),
        kind,
        name: trimmedName,
        genreId,
        genre: trimmedGenre,
        artist,
        artistName: selectedArtistObj?.name || existing?.artistName,
        isPremium,
        art: artIndex,
        cover: resolvedCover,
        audio: isAlbum ? undefined : primaryAudio,
        audioUrls: isAlbum ? undefined : audioUrlsObj,
        audioTiers: isAlbum
          ? undefined
          : {
              normal: Boolean(resolvedNormal),
              high: Boolean(resolvedHigh),
              lossless: Boolean(resolvedLossless),
            },
        fileName: isAlbum ? undefined : nextFileName,
        duration: isAlbum ? undefined : nextDuration,
        canvasUrl: isAlbum ? undefined : resolvedCanvas,
        mvUrl: isAlbum ? undefined : nextMv,
        hasCanvas: Boolean(!isAlbum && resolvedCanvas),
        lyrics: isAlbum ? undefined : lyrics.trim(),
        hasLyrics: Boolean(!isAlbum && lyrics.trim()),
        songs: isAlbum ? selectedSongs : [],
        status,
        created: existing?.created || Date.now(),
        note: existing?.note ?? '',
      };

      const msg = existing
        ? 'Cập nhật bản phát hành'
        : status === 'draft'
          ? 'Lưu bản nháp'
          : status === 'approved'
            ? 'Phát hành mới'
            : 'Gửi kiểm duyệt';

      saveTrack(nextTrack, !existing, msg, role);
      if (!existing) {
        try {
          localStorage.removeItem(draftKey);
        } catch {
          // Ignore
        }
      }
      if (currentSongId === nextTrack.id && audioFile) stopPlayer();
      setFilter('all');
      setQuery('');
      setBusy(false);
      onClose();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Không thể lưu thay đổi.');
    }
  };

  return (
    <DialogModal open={true} title={existing ? 'Chỉnh sửa bản phát hành' : `Thêm ${kind.toLowerCase()}`} onClose={onClose} busy={busy}>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          {!existing && restoredDraft ? (
            <div className="draft-banner">
              <span>Đã khôi phục bản nháp gần nhất từ trình duyệt.</span>
              <button type="button" className="btn small" onClick={clearDraft}>
                Xóa nháp
              </button>
            </div>
          ) : null}
          <label className="field">
            Tên {kind.toLowerCase()}
            <input name="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />
          </label>

          <div className="split">
            <label className="field">
              Nghệ sĩ
              <select name="artist" value={artist} onChange={(e) => setArtist(e.target.value)}>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Thể loại
              {data.genres.length ? (
                <select
                  name="genre"
                  value={genreId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setGenreId(nextId);
                    setGenre(data.genres.find((g) => g.id === nextId)?.name || nextId);
                  }}
                >
                  {data.genres.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              ) : (
                <input name="genre" value={genre} onChange={(e) => setGenre(e.target.value)} required maxLength={100} />
              )}
            </label>
          </div>

          {isAlbum ? (
            <div className="field">
              Bài hát trong album
              <div className="checklist">
                {availableSongs.length ? (
                  availableSongs.map((t) => (
                    <label key={t.id} className="check-row">
                      <input
                        type="checkbox"
                        checked={selectedSongs.includes(t.id)}
                        onChange={(e) =>
                          setSelectedSongs((prev) => (e.target.checked ? [...prev, t.id] : prev.filter((id) => id !== t.id)))
                        }
                      />
                      <Artwork item={t} />
                      <span>
                        {t.name} · {artistName(t)}
                      </span>
                    </label>
                  ))
                ) : (
                  <small>Chưa có bài hát khả dụng.</small>
                )}
              </div>
            </div>
          ) : (
            <>
              <label className="field">
                Link âm thanh · Chuẩn 128 kbps (normal)
                <input
                  type="url"
                  placeholder="https://res.cloudinary.com/..._normal.mp3"
                  value={normalUrl}
                  onChange={(e) => setNormalUrl(e.target.value)}
                />
              </label>

              <label className="field">
                Link âm thanh · Cao 320 kbps (high)
                <input
                  type="url"
                  placeholder="https://res.cloudinary.com/..._high.mp3"
                  value={highUrl}
                  onChange={(e) => setHighUrl(e.target.value)}
                />
              </label>

              <label className="field">
                Link âm thanh · Lossless FLAC (lossless)
                <input
                  type="url"
                  placeholder="https://res.cloudinary.com/..._lossless.flac"
                  value={losslessUrl}
                  onChange={(e) => setLosslessUrl(e.target.value)}
                />
              </label>

              <div className="split">
                <label className="field">
                  Tải tệp âm thanh mới
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setAudioFile(f);
                      if (audioPreview) URL.revokeObjectURL(audioPreview);
                      setAudioPreview(f ? URL.createObjectURL(f) : '');
                    }}
                  />
                </label>
                <label className="field">
                  Mức chất lượng tải lên
                  <select value={uploadTier} onChange={(e) => setUploadTier(e.target.value as 'normal' | 'high' | 'lossless')}>
                    <option value="normal">Chuẩn (128 kbps)</option>
                    <option value="high">Cao (320 kbps)</option>
                    <option value="lossless">Lossless (FLAC)</option>
                  </select>
                </label>
              </div>

              {previewAudioSrc ? (
                <audio
                  ref={audioRef}
                  className="media-preview"
                  controls
                  preload="metadata"
                  src={previewAudioSrc}
                  onLoadedMetadata={handleAudioMetadata}
                  onPlay={pausePlayer}
                />
              ) : null}

              <label className="field">
                Thời lượng bài hát (giây · tự đồng bộ khi tải audio)
                <input
                  type="number"
                  min={0}
                  max={3600}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Math.max(0, Number(e.target.value) || 0))}
                />
                <small>Hiển thị: {formatTime(durationSec)} ({durationSec * 1000} ms)</small>
              </label>

              <label className="field">
                Video ngắn Canvas (link .mp4/.webm)
                <input
                  type="url"
                  placeholder="https://res.cloudinary.com/.../canvas.mp4"
                  value={canvasUrl}
                  onChange={(e) => setCanvasUrl(e.target.value)}
                />
              </label>

              <label className="field">
                Hoặc tải video Canvas (.mp4 / .webm)
                <input
                  type="file"
                  accept="video/mp4,video/webm"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setCanvasFile(f);
                    if (canvasPreview) URL.revokeObjectURL(canvasPreview);
                    setCanvasPreview(f ? URL.createObjectURL(f) : '');
                  }}
                />
              </label>

              {canvasPreview || canvasUrl ? (
                <video
                  className="canvas-preview"
                  controls
                  loop
                  muted
                  playsInline
                  src={canvasPreview || canvasUrl}
                />
              ) : null}

              <label className="field">
                Video MV đầy đủ (link YouTube hoặc .mp4)
                <input
                  type="url"
                  placeholder="https://www.youtube.com/watch?v=... hoặc https://.../mv.mp4"
                  value={mvUrl}
                  onChange={(e) => setMvUrl(e.target.value)}
                />
              </label>

              <label className="field">
                Lời bài hát (hỗ trợ định dạng .lrc)
                <textarea
                  rows={5}
                  placeholder="[00:12.00] Dòng lời đầu tiên..."
                  value={lyrics}
                  onChange={(e) => setLyrics(e.target.value)}
                />
              </label>
            </>
          )}

          <label className="field">
            Link ảnh bìa (HTTPS)
            <input
              type="url"
              placeholder="https://res.cloudinary.com/.../cover.webp"
              value={coverUrl}
              onChange={(e) => setCoverUrl(e.target.value)}
            />
          </label>

          <label className="field">
            Hoặc tải ảnh bìa lên
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setCoverFile(f);
                if (coverPreview) URL.revokeObjectURL(coverPreview);
                setCoverPreview(f ? URL.createObjectURL(f) : '');
              }}
            />
            {coverPreview || coverUrl ? (
              <img className="form-preview" alt="Ảnh xem trước" src={coverPreview || coverUrl} />
            ) : null}
          </label>

          <div className="field">
            Bìa có sẵn
            <div className="art-choices">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <label key={i}>
                  <input
                    type="radio"
                    name="art"
                    aria-label={`Bìa ${i + 1}`}
                    checked={artIndex === i}
                    onChange={() => setArtIndex(i)}
                  />
                  <Artwork item={{ art: i }} />
                </label>
              ))}
            </div>
          </div>

          <label className="check-row">
            <input type="checkbox" checked={isPremium} onChange={(e) => setIsPremium(e.target.checked)} />
            Bài hát / Album dành riêng cho gói Premium
          </label>

          {!existing || isStaffMod ? (
            <label className="field">
              Trạng thái phát hành
              <select name="status" value={status} onChange={(e) => setStatus(e.target.value as TrackStatus)}>
                <option value="draft">Lưu bản nháp</option>
                <option value="pending">Gửi kiểm duyệt</option>
                {isStaffMod ? <option value="approved">Duyệt phát hành</option> : null}
              </select>
            </label>
          ) : null}
        </div>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="modal-actions">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Đang lưu...' : existing ? 'Lưu thay đổi' : 'Lưu bản phát hành'}
          </button>
        </div>
      </form>
    </DialogModal>
  );
}
