import { useEffect, useMemo, useState } from 'react';
import { capPreviewDuration } from '@/auth/permissions';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { EmptyState, TierPill } from '@/components/StatusTag';
import { useOptionalOpenDetail } from '@/features/detail/detailNavContext';
import { ShareSongModal } from '@/features/player/ShareSongModal';
import { formatTime } from '@/lib/format';
import { toGenreDetailTarget } from '@/lib/genres';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { Track } from '@/lib/types';

interface ParsedLyricLine {
  timeSec: number | null;
  text: string;
}

const EQ_PRESETS = ['Phẳng', 'Bass Boost', 'Vocal', 'Acoustic', 'Pop', 'Rock', 'EDM'];
const SLEEP_OPTIONS = [0, 5, 15, 30, 45, 60];

function parseLrc(raw?: string): ParsedLyricLine[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/\r?\n/)
    .map((line) => {
      const m = line.match(/^\[(\d{1,2}):(\d{2})(?:\.\d+)?\]\s*(.*)$/);
      if (m) {
        return {
          timeSec: Number(m[1]) * 60 + Number(m[2]),
          text: m[3].trim(),
        };
      }
      return { timeSec: null, text: line.trim() };
    })
    .filter((entry) => entry.text.length > 0);
}

export function KaraokePlayerModal({
  open,
  track,
  queueTracks,
  onClose,
}: {
  open: boolean;
  track: Track | undefined;
  queueTracks: Track[];
  onClose: () => void;
}) {
  const { role } = useAuth();
  const { data, artistName, effectiveQualityLabel, updateSettings, toggleFavorite, showToast } = useDemoStore();
  const openDetail = useOptionalOpenDetail();
  const {
    currentSongId,
    playerPlaying,
    playerCurrentTime,
    playerDuration,
    playerLoop,
    vinylMode,
    toggleVinylMode,
    togglePlayerLoop,
    playTrack,
    stepTrack,
    seekTrack,
    pausePlayer,
  } = useAudio();

  const [tab, setTab] = useState<'lyrics' | 'queue' | 'audio'>('lyrics');
  const [sleepMin, setSleepMin] = useState(0);
  const [sleepRemainSec, setSleepRemainSec] = useState(0);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (sleepRemainSec <= 0) return;
    const id = window.setInterval(() => {
      setSleepRemainSec((prev) => {
        if (prev <= 1) {
          pausePlayer();
          setSleepMin(0);
          showToast('Hẹn giờ ngủ đã hết — đã tạm dừng phát nhạc.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pausePlayer, showToast, sleepRemainSec]);

  const lyrics = useMemo(() => parseLrc(track?.lyrics), [track?.lyrics]);

  if (!track) {
    return <DialogModal open={false} title="" onClose={onClose} children={null} />;
  }

  const rawDuration = track.id === currentSongId && playerDuration > 0 ? playerDuration : track.duration || 24;
  const duration = capPreviewDuration(rawDuration, role === 'guest', data.plans);
  const elapsed = track.id === currentSongId ? Math.min(playerCurrentTime, duration) : 0;
  const isPlaying = track.id === currentSongId && playerPlaying;
  const isFav = data.favorites.includes(track.id);
  const hasLyrics = lyrics.length > 0;

  let activeLyricIdx = -1;
  for (let i = 0; i < lyrics.length; i++) {
    const t = lyrics[i].timeSec;
    if (t !== null && elapsed >= t) activeLyricIdx = i;
  }

  const handleSeekSec = (sec: number) => {
    if (duration <= 0) return;
    seekTrack(Math.min(Math.max(sec / duration, 0), 1), track);
  };

  const handleSelectSleep = (minutes: number) => {
    setSleepMin(minutes);
    setSleepRemainSec(minutes * 60);
    showToast(minutes > 0 ? `Đã hẹn giờ tắt nhạc sau ${minutes} phút.` : 'Đã tắt hẹn giờ ngủ.');
  };

  return (
    <>
      <DialogModal open={open} title="Đang phát · Karaoke & Điều khiển" onClose={onClose}>
        <div className="kp-top">
          <div className={`kp-disc ${vinylMode ? 'vinyl' : ''} ${isPlaying ? 'spinning' : ''}`}>
            <Artwork item={track} />
          </div>
          <div className="kp-meta">
            <TierPill tone="lime">{effectiveQualityLabel(role)}</TierPill>
            <h2>{track.name}</h2>
            <p className="sub">
              {artistName(track)}
              {track.genre && openDetail ? (
                <>
                  {' · '}
                  <button
                    type="button"
                    className="sp-genre-link"
                    onClick={() => {
                      onClose();
                      openDetail(toGenreDetailTarget({ id: track.genreId, name: track.genre }));
                    }}
                  >
                    {track.genre}
                  </button>
                </>
              ) : track.genre ? (
                ` · ${track.genre}`
              ) : null}
            </p>
            <div className="kp-controls">
              <button type="button" className="icon-btn" aria-label="Bài trước" onClick={() => stepTrack(-1, role)}>
                <Icon name="prev" />
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={() => void playTrack(track.id, role)}
              >
                <Icon name={isPlaying ? 'pause' : 'play'} />
                {isPlaying ? 'Tạm dừng' : 'Phát'}
              </button>
              <button type="button" className="icon-btn" aria-label="Bài tiếp" onClick={() => stepTrack(1, role)}>
                <Icon name="next" />
              </button>
              <button
                type="button"
                className="icon-btn"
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
        </div>

        <div className="kp-progress">
          <span>{formatTime(elapsed)}</span>
          <input
            type="range"
            min={0}
            max={1000}
            value={duration > 0 ? Math.round((elapsed / duration) * 1000) : 0}
            onChange={(e) => seekTrack(Number(e.target.value) / 1000, track)}
            aria-label="Tua thời gian bài hát"
          />
          <span>{formatTime(duration)}</span>
        </div>

        <div className="track-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'lyrics'} className={tab === 'lyrics' ? 'active' : ''} onClick={() => setTab('lyrics')}>
            Lời Karaoke
          </button>
          <button type="button" role="tab" aria-selected={tab === 'queue'} className={tab === 'queue' ? 'active' : ''} onClick={() => setTab('queue')}>
            Hàng đợi ({queueTracks.length})
          </button>
          <button type="button" role="tab" aria-selected={tab === 'audio'} className={tab === 'audio' ? 'active' : ''} onClick={() => setTab('audio')}>
            EQ &amp; Hẹn giờ
          </button>
        </div>

        {tab === 'lyrics' ? (
          hasLyrics ? (
            <div className="kp-lyrics">
              {lyrics.map((line, idx) => (
                <button
                  key={idx}
                  type="button"
                  className={`kp-lyric-line ${idx === activeLyricIdx ? 'active' : ''}`}
                  onClick={() => {
                    if (line.timeSec !== null) handleSeekSec(line.timeSec);
                  }}
                >
                  {line.timeSec !== null ? <span className="lyric-time">{formatTime(line.timeSec)}</span> : null}
                  <span>{line.text}</span>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState message="Bài hát này chưa có lời." />
          )
        ) : tab === 'queue' ? (
          <div className="album-track-list">
            {queueTracks.map((qt, idx) => (
              <button
                key={qt.id}
                type="button"
                className={`album-track-row ${qt.id === track.id ? 'current' : ''}`}
                onClick={() => void playTrack(qt.id, role)}
              >
                <span className="album-track-idx">{idx + 1}</span>
                <Artwork item={qt} />
                <div className="grow">
                  <b className="cut">{qt.name}</b>
                  <small className="sub cut">{artistName(qt)}</small>
                </div>
                <Icon name={qt.id === currentSongId && playerPlaying ? 'pause' : 'play'} />
              </button>
            ))}
          </div>
        ) : (
          <div className="kp-audio-panel">
            <section className="track-section">
              <h4>Equalizer ({data.userSettings.eq})</h4>
              <div className="ai-chips">
                {EQ_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`ai-chip ${data.userSettings.eq === preset ? 'active' : ''}`}
                    onClick={() => updateSettings({ eq: preset }, `Đã chọn EQ: ${preset}`)}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </section>
            <section className="track-section">
              <h4>
                Hẹn giờ ngủ {sleepRemainSec > 0 ? `(còn ${formatTime(sleepRemainSec)})` : ''}
              </h4>
              <div className="ai-chips">
                {SLEEP_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`ai-chip ${sleepMin === m ? 'active' : ''}`}
                    onClick={() => handleSelectSleep(m)}
                  >
                    {m === 0 ? 'Tắt' : `${m} phút`}
                  </button>
                ))}
              </div>
            </section>
            <div className="tools">
              <button type="button" className="btn small" onClick={toggleVinylMode}>
                <Icon name="disc" />
                Đĩa quay: {vinylMode ? 'Bật' : 'Tắt'}
              </button>
              <button type="button" className="btn small" onClick={togglePlayerLoop}>
                <Icon name="loop" />
                Lặp bài: {playerLoop ? 'Bật' : 'Tắt'}
              </button>
            </div>
          </div>
        )}
      </DialogModal>

      <ShareSongModal
        open={shareOpen}
        track={track}
        onClose={() => setShareOpen(false)}
      />
    </>
  );
}
