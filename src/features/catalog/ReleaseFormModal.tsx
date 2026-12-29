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

type AudioTierKey = 'normal' | 'high' | 'lossless';

const AUDIO_TIER_META: Array<{ key: AudioTierKey; label: string; hint: string }> = [
  { key: 'normal', label: 'Chuẩn 128 kbps', hint: 'MP3 / M4A / OGG' },
  { key: 'high', label: 'Cao 320 kbps', hint: 'MP3 / M4A / WAV' },
  { key: 'lossless', label: 'Lossless (FLAC)', hint: 'FLAC / WAV' },
];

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

  const [kind, setKind] = useState<TrackKind | ''>(existing?.kind || initialKind || '');
  const [name, setName] = useState(existing?.name || '');
  const [artist, setArtist] = useState(existing?.artist || activeArtistId);
  const [genreId, setGenreId] = useState(existing?.genreId || data.genres[0]?.id || 'vpop');
  const [genre, setGenre] = useState(existing?.genre || data.genres[0]?.name || 'V-Pop');
  const [isPremium, setIsPremium] = useState(existing ? Boolean(existing.isPremium) : false);
  const [selectedSongs, setSelectedSongs] = useState<string[]>(existing?.songs || []);
  const [artIndex, setArtIndex] = useState(existing?.art ?? 0);
  const [status, setStatus] = useState<TrackStatus>(
    existing ? existing.status : isStaffMod ? 'approved' : 'draft'
  );

  // Ảnh bìa: giữ ảnh cũ từ Firestore hoặc thay bằng file tải lên trực tiếp
  const [keptCover, setKeptCover] = useState<string>(
    existing?.cover && isRemoteMediaUrl(existing.cover) ? existing.cover : ''
  );
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState('');

  // Âm thanh 3 mức chất lượng: CHỈ dùng file tải lên trực tiếp (hoặc giữ file đã lưu trên Firestore)
  const initialNormal = existing?.audioUrls?.normal || '';
  const initialHigh =
    existing?.audioUrls?.high ||
    (!initialNormal && !existing?.audioUrls?.lossless && existing?.audio && isRemoteMediaUrl(existing.audio)
      ? existing.audio
      : '');
  const initialLossless = existing?.audioUrls?.lossless || '';

  const [keptAudio, setKeptAudio] = useState<Record<AudioTierKey, string>>({
    normal: initialNormal,
    high: initialHigh,
    lossless: initialLossless,
  });
  const [audioFiles, setAudioFiles] = useState<Record<AudioTierKey, File | null>>({
    normal: null,
    high: null,
    lossless: null,
  });
  const [audioPreviews, setAudioPreviews] = useState<Record<AudioTierKey, string>>({
    normal: '',
    high: '',
    lossless: '',
  });
  const [durationSec, setDurationSec] = useState<number>(
    existing?.duration ? Math.round(existing.duration) : 0
  );

  // Video Canvas & MV đầy đủ: CHỈ dùng file video trực tiếp
  const [keptCanvas, setKeptCanvas] = useState(existing?.canvasUrl || '');
  const [canvasFile, setCanvasFile] = useState<File | null>(null);
  const [canvasPreview, setCanvasPreview] = useState('');

  const [keptMv, setKeptMv] = useState(existing?.mvUrl || '');
  const [mvFile, setMvFile] = useState<File | null>(null);
  const [mvPreview, setMvPreview] = useState('');

  // Lời bài hát: nhập trực tiếp hoặc nạp từ file .lrc / .txt
  const [lyrics, setLyrics] = useState(existing?.lyrics || '');
  const [lyricsFileName, setLyricsFileName] = useState('');

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const previewsRef = useRef({
    coverPreview: '',
    canvasPreview: '',
    mvPreview: '',
    audioPreviews: { normal: '', high: '', lossless: '' } as Record<AudioTierKey, string>,
  });

  useEffect(() => {
    previewsRef.current = { coverPreview, canvasPreview, mvPreview, audioPreviews };
  }, [audioPreviews, canvasPreview, coverPreview, mvPreview]);

  useEffect(() => {
    return () => {
      const p = previewsRef.current;
      if (p.coverPreview) URL.revokeObjectURL(p.coverPreview);
      if (p.canvasPreview) URL.revokeObjectURL(p.canvasPreview);
      if (p.mvPreview) URL.revokeObjectURL(p.mvPreview);
      if (p.audioPreviews.normal) URL.revokeObjectURL(p.audioPreviews.normal);
      if (p.audioPreviews.high) URL.revokeObjectURL(p.audioPreviews.high);
      if (p.audioPreviews.lossless) URL.revokeObjectURL(p.audioPreviews.lossless);
    };
  }, []);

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

  const previewAudioSrc =
    audioPreviews.high ||
    audioPreviews.lossless ||
    audioPreviews.normal ||
    keptAudio.high ||
    keptAudio.lossless ||
    keptAudio.normal;

  const handleAudioMetadata = () => {
    const dur = audioRef.current?.duration;
    if (dur && Number.isFinite(dur) && dur > 0) {
      setDurationSec(Math.round(dur));
    }
  };

  const handlePickAudioFile = (tier: AudioTierKey, file: File | null) => {
    setAudioFiles((prev) => ({ ...prev, [tier]: file }));
    setAudioPreviews((prev) => {
      if (prev[tier]) URL.revokeObjectURL(prev[tier]);
      return { ...prev, [tier]: file ? URL.createObjectURL(file) : '' };
    });
  };

  const handleClearAudio = (tier: AudioTierKey) => {
    handlePickAudioFile(tier, null);
    setKeptAudio((prev) => ({ ...prev, [tier]: '' }));
  };

  const handlePickLyricsFile = async (file: File | null) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError('Chọn tệp lời bài hát (.lrc hoặc .txt) dưới 2 MB.');
      return;
    }
    try {
      const content = await file.text();
      setLyrics(content);
      setLyricsFileName(file.name);
      setError('');
    } catch {
      setError('Không thể đọc tệp lời bài hát.');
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
      let nextCover: string | null = keptCover || null;
      const nextAudioKeys: Record<AudioTierKey, string> = {
        normal: keptAudio.normal,
        high: keptAudio.high,
        lossless: keptAudio.lossless,
      };
      let nextFileName = existing?.fileName;
      let nextDuration = durationSec > 0 ? durationSec : existing?.duration;
      let nextCanvas = keptCanvas;
      let nextMv = keptMv;

      if (isAlbum) {
        if (status !== 'draft' && !selectedSongs.length) {
          throw new Error('Chọn bài hát cho album trước khi gửi.');
        }
      } else {
        for (const { key: tier } of AUDIO_TIER_META) {
          const f = audioFiles[tier];
          if (!f) continue;
          if (f.size > 70 * 1024 * 1024) {
            throw new Error(`Tệp âm thanh (${tier}) vượt quá 70 MB.`);
          }
          const uploadKey = uid();
          nextAudioKeys[tier] = uploadKey;
          nextFileName = f.name;
          files.push([uploadKey, f]);
        }

        const measuredDur = audioRef.current?.duration;
        if (measuredDur && Number.isFinite(measuredDur) && measuredDur > 0) {
          nextDuration = Math.round(measuredDur);
        }

        const hasAnyAudio = Boolean(nextAudioKeys.normal || nextAudioKeys.high || nextAudioKeys.lossless);
        if (!hasAnyAudio && status !== 'draft') {
          throw new Error('Hãy tải lên ít nhất 1 tệp âm thanh (128k / 320k / FLAC).');
        }

        if (canvasFile) {
          if (canvasFile.size > 50 * 1024 * 1024) {
            throw new Error('Chọn video Canvas (.mp4 / .webm) dưới 50 MB.');
          }
          const uploadKey = uid();
          nextCanvas = uploadKey;
          files.push([uploadKey, canvasFile]);
        }

        if (mvFile) {
          if (mvFile.size > 150 * 1024 * 1024) {
            throw new Error('Chọn video MV (.mp4 / .webm) dưới 150 MB.');
          }
          const uploadKey = uid();
          nextMv = uploadKey;
          files.push([uploadKey, mvFile]);
        }
      }

      if (coverFile) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(coverFile.type) || coverFile.size > 12 * 1024 * 1024) {
          throw new Error('Chọn ảnh bìa JPG, PNG hoặc WebP dưới 12 MB.');
        }
        try {
          const bitmap = await createImageBitmap(coverFile);
          bitmap.close();
        } catch {
          throw new Error('Tệp ảnh bìa không đọc được.');
        }
        const uploadKey = uid();
        nextCover = uploadKey;
        files.push([uploadKey, coverFile]);
      }

      const remoteUrls = await saveFiles(files);
      const resolveUrl = (val?: string) => (val ? (remoteUrls.get(val) ?? val) : undefined);

      const resolvedCover = nextCover ? (remoteUrls.get(nextCover) ?? nextCover) : null;
      const resolvedNormal = resolveUrl(nextAudioKeys.normal);
      const resolvedHigh = resolveUrl(nextAudioKeys.high);
      const resolvedLossless = resolveUrl(nextAudioKeys.lossless);
      const resolvedCanvas = resolveUrl(nextCanvas);
      const resolvedMv = resolveUrl(nextMv);

      const audioUrlsObj: AudioTierUrls = {
        ...(resolvedNormal ? { normal: resolvedNormal } : {}),
        ...(resolvedHigh ? { high: resolvedHigh } : {}),
        ...(resolvedLossless ? { lossless: resolvedLossless } : {}),
      };
      const primaryAudio = resolvedHigh || resolvedNormal || resolvedLossless;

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
        mvUrl: isAlbum ? undefined : resolvedMv,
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
      const replacedAudio = Boolean(audioFiles.normal || audioFiles.high || audioFiles.lossless);
      if (currentSongId === nextTrack.id && replacedAudio) stopPlayer();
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
    <DialogModal
      open={true}
      title={existing ? 'Chỉnh sửa bản phát hành' : `Thêm ${kind.toLowerCase()}`}
      onClose={onClose}
      busy={busy}
    >
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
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
              <div className="field">
                <span>Tệp âm thanh (tải file trực tiếp, tối đa 70 MB/file)</span>
                <div className="form-grid" style={{ gap: 10, marginTop: 6 }}>
                  {AUDIO_TIER_META.map(({ key: tier, label, hint }) => {
                    const chosenFile = audioFiles[tier];
                    const hasSaved = Boolean(keptAudio[tier]);
                    return (
                      <div key={tier} className="upload-tier-row">
                        <div className="upload-tier-meta">
                          <strong>{label}</strong>
                          <small className="sub">
                            {chosenFile
                              ? `File mới: ${chosenFile.name}`
                              : hasSaved
                                ? 'Đã có file trên hệ thống (chọn file mới để thay thế)'
                                : `Chưa có file · Hỗ trợ ${hint}`}
                          </small>
                        </div>
                        <div className="tools">
                          <input
                            type="file"
                            accept="audio/*"
                            aria-label={`Tải tệp âm thanh ${label}`}
                            onChange={(e) => handlePickAudioFile(tier, e.target.files?.[0] || null)}
                          />
                          {chosenFile || hasSaved ? (
                            <button type="button" className="btn small" onClick={() => handleClearAudio(tier)}>
                              Gỡ
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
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
                Thời lượng bài hát (giây · tự nhận khi chọn file âm thanh)
                <input
                  type="number"
                  min={0}
                  max={3600}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Math.max(0, Number(e.target.value) || 0))}
                />
                <small>Hiển thị: {formatTime(durationSec)} ({durationSec * 1000} ms)</small>
              </label>

              <div className="field">
                <span>Video ngắn Canvas (.mp4 / .webm, tối đa 50 MB)</span>
                <div className="tools">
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
                  {canvasFile || keptCanvas ? (
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        setCanvasFile(null);
                        setKeptCanvas('');
                        if (canvasPreview) URL.revokeObjectURL(canvasPreview);
                        setCanvasPreview('');
                      }}
                    >
                      Gỡ Canvas
                    </button>
                  ) : null}
                </div>
                {canvasPreview || keptCanvas ? (
                  <video
                    className="canvas-preview"
                    controls
                    loop
                    muted
                    playsInline
                    src={canvasPreview || keptCanvas}
                  />
                ) : null}
              </div>

              <div className="field">
                <span>Video MV đầy đủ (.mp4 / .webm, tối đa 150 MB)</span>
                <div className="tools">
                  <input
                    type="file"
                    accept="video/mp4,video/webm"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      setMvFile(f);
                      if (mvPreview) URL.revokeObjectURL(mvPreview);
                      setMvPreview(f ? URL.createObjectURL(f) : '');
                    }}
                  />
                  {mvFile || keptMv ? (
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => {
                        setMvFile(null);
                        setKeptMv('');
                        if (mvPreview) URL.revokeObjectURL(mvPreview);
                        setMvPreview('');
                      }}
                    >
                      Gỡ MV
                    </button>
                  ) : null}
                </div>
                {mvPreview || keptMv ? (
                  <video className="canvas-preview" controls playsInline src={mvPreview || keptMv} />
                ) : null}
              </div>

              <div className="field">
                <span>Lời bài hát (nhập hoặc tải file .lrc / .txt)</span>
                <div className="tools">
                  <input
                    type="file"
                    accept=".lrc,.txt,text/plain"
                    aria-label="Tải tệp lời bài hát .lrc hoặc .txt"
                    onChange={(e) => void handlePickLyricsFile(e.target.files?.[0] || null)}
                  />
                  {lyricsFileName ? <small className="sub">Đã nạp: {lyricsFileName}</small> : null}
                </div>
                <textarea
                  rows={5}
                  placeholder="[00:12.00] Dòng lời đầu tiên..."
                  value={lyrics}
                  onChange={(e) => setLyrics(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="field">
            <span>Ảnh bìa (JPG / PNG / WebP, tối đa 12 MB)</span>
            <div className="tools">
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
              {coverFile || keptCover ? (
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    setCoverFile(null);
                    setKeptCover('');
                    if (coverPreview) URL.revokeObjectURL(coverPreview);
                    setCoverPreview('');
                  }}
                >
                  Gỡ ảnh
                </button>
              ) : null}
            </div>
            {coverPreview || keptCover ? (
              <img className="form-preview" alt="Ảnh xem trước" src={coverPreview || keptCover} />
            ) : null}
          </div>

          <div className="field">
            Bìa có sẵn (dùng khi chưa tải ảnh)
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
            {busy ? 'Đang tải & lưu...' : existing ? 'Lưu thay đổi' : 'Lưu bản phát hành'}
          </button>
        </div>
      </form>
    </DialogModal>
  );
}
