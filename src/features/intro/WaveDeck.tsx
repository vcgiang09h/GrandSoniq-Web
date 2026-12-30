import { useCallback, useEffect, useRef } from 'react';
import { capPreviewDuration, resolveGuestPreviewSeconds } from '@/auth/permissions';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { TierPill } from '@/components/StatusTag';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { formatTime } from '@/lib/format';

export function WaveDeck({ onInspectSong }: { onInspectSong?: (songId: string) => void } = {}) {
  const { openAccessModal } = useAuth();
  const { data, activeUid, artistName } = useDemoStore();
  const {
    introSongId,
    introPlaying,
    introCurrentTime,
    introDuration,
    toggleSample,
    stepSample,
    seekSample,
    closeSample,
  } = useAudio();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const song = data.tracks.find((t) => t.id === introSongId);
  const isGuestPreview = !activeUid;
  const previewLimit = resolveGuestPreviewSeconds(data.plans);
  const effectiveDuration = capPreviewDuration(
    introDuration > 0 ? introDuration : song?.duration || previewLimit,
    isGuestPreview,
    data.plans
  );
  const displayTime = Math.min(introCurrentTime, effectiveDuration);

  const drawWave = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !song) return;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = window.devicePixelRatio || 1;
    canvas.width = w * scale;
    canvas.height = h * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(scale, scale);
    const count = Math.floor(w / 4);
    const fraction = effectiveDuration > 0 ? displayTime / effectiveDuration : 0;
    const seed = song.id.charCodeAt(1) || 48;
    for (let i = 0; i < count; i++) {
      const barH = 3 + Math.round((h - 6) * (0.62 + 0.38 * Math.cos(0.25 * i)) * (0.6 + 0.4 * Math.sin(i * 8.4 + seed)));
      ctx.fillStyle = i / count < fraction ? '#dfff73' : 'rgba(255, 255, 255, 0.32)';
      ctx.fillRect(1 + 4 * i, Math.floor((h - barH) / 2), 2, barH);
    }
  }, [displayTime, effectiveDuration, song]);

  useEffect(() => {
    drawWave();
  }, [drawWave]);

  useEffect(() => {
    const onResize = () => drawWave();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [drawWave]);

  if (!song) return null;

  return (
    <div className="deck" aria-label="Trình nghe thử" role="region">
      <div className="deck-track" aria-live="polite">
        <span
          className={`vinyl-spin ${introPlaying ? 'spinning' : ''}`}
          style={{ display: 'inline-flex', borderRadius: '50%', overflow: 'hidden' }}
        >
          <Artwork item={song} />
        </span>
        {onInspectSong ? (
          <button
            type="button"
            className="deck-track-btn grow"
            title="Xem chi tiết bài hát"
            onClick={() => onInspectSong(song.id)}
          >
            <strong className="cut">{song.name}</strong>
            <small className="cut">{artistName(song)}</small>
          </button>
        ) : (
          <span className="grow">
            <strong className="cut">{song.name}</strong>
            <small className="cut">{artistName(song)}</small>
          </span>
        )}
      </div>

      <div className="deck-tools">
        <button type="button" className="icon-btn" title="Bài trước" aria-label="Bài trước" onClick={() => stepSample(-1)}>
          <Icon name="prev" />
        </button>
        <button
          type="button"
          className="intro-play deck-play"
          aria-pressed={introPlaying}
          aria-label={`${introPlaying ? 'Tạm dừng' : 'Nghe thử'} ${song.name} · ${artistName(song)}`}
          onClick={() => void toggleSample(song.id)}
        >
          <Icon name={introPlaying ? 'pause' : 'play'} />
        </button>
        <button type="button" className="icon-btn" title="Bài tiếp theo" aria-label="Bài tiếp theo" onClick={() => stepSample(1)}>
          <Icon name="next" />
        </button>
      </div>

      <div className="deck-progress">
        <span className="elapsed">{formatTime(displayTime)}</span>
        <label className="wave-seek">
          <canvas ref={canvasRef} aria-hidden="true" />
          <input
            type="range"
            min={0}
            max={effectiveDuration}
            step={0.1}
            value={displayTime}
            aria-label="Vị trí nghe thử"
            aria-valuetext={`${formatTime(displayTime)} / ${formatTime(effectiveDuration)}`}
            onChange={(e) => seekSample(Number(e.target.value))}
          />
        </label>
        <span className="deck-duration">{formatTime(effectiveDuration)}</span>
      </div>

      <div className="deck-extras">
        {isGuestPreview ? (
          <>
            <TierPill tone="lime" className="deck-preview-pill">
              Nghe thử {previewLimit}s
            </TierPill>
            <button
              type="button"
              className="btn primary small deck-login-btn"
              onClick={() => openAccessModal()}
            >
              Đăng nhập
            </button>
          </>
        ) : null}
        <button type="button" className="icon-btn" title="Đóng trình phát" aria-label="Đóng trình phát" onClick={closeSample}>
          <Icon name="close" />
        </button>
      </div>
    </div>
  );
}
