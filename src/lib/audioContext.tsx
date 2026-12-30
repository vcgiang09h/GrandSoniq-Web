import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  capPreviewDuration,
  clampPreviewSeekSeconds,
  resolveGuestPreviewSeconds,
} from '@/auth/permissions';
import { isFirebaseConfigured } from '@/lib/firebase';
import { getTrackAudioSource } from '@/lib/mediaDb';
import { isPlayable } from '@/lib/trend';
import type { RoleKey, Track } from '@/lib/types';
import { AudioEngineContext, type AudioContextValue } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const { data, activeUid, mediaURLs, publishedSongs, showToast, recordPlay } = useDemoStore();
  const guestPreviewSeconds = resolveGuestPreviewSeconds(data.plans);

  const introAudioRef = useRef<HTMLAudioElement | null>(null);
  const playerAudioRef = useRef<HTMLAudioElement | null>(null);

  // Intro state
  const [introSongId, setIntroSongId] = useState('');
  const [introPlaying, setIntroPlaying] = useState(false);
  const [introCurrentTime, setIntroCurrentTime] = useState(0);
  const [introDuration, setIntroDuration] = useState(24);
  const [introQueue, setIntroQueue] = useState<string[]>([]);
  const [introContext, setIntroContext] = useState('');

  // Console player state
  const [currentSongId, setCurrentSongId] = useState('');
  const [playerPlaying, setPlayerPlaying] = useState(false);
  const [playerCurrentTime, setPlayerCurrentTime] = useState(0);
  const [playerDuration, setPlayerDuration] = useState(24);
  const [playerVolume, setPlayerVolumeState] = useState(85);
  const [playerMuted, setPlayerMuted] = useState(false);
  const [playerLoop, setPlayerLoop] = useState(false);
  const [vinylMode, setVinylMode] = useState(true);

  const introStateRef = useRef({ introSongId, introQueue, introContext });
  useEffect(() => {
    introStateRef.current = { introSongId, introQueue, introContext };
  }, [introSongId, introQueue, introContext]);

  const playerStateRef = useRef({ currentSongId, playerLoop });
  useEffect(() => {
    playerStateRef.current = { currentSongId, playerLoop };
  }, [currentSongId, playerLoop]);

  const activeUidRef = useRef(activeUid);
  const plansRef = useRef(data.plans);
  const guestPreviewSecondsRef = useRef(guestPreviewSeconds);
  const playerRoleRef = useRef<RoleKey>('guest');

  useEffect(() => {
    activeUidRef.current = activeUid;
    plansRef.current = data.plans;
    guestPreviewSecondsRef.current = guestPreviewSeconds;
  }, [activeUid, data.plans, guestPreviewSeconds]);

  const isPlayerGuestLimited = useCallback(
    () => playerRoleRef.current === 'guest' || (isFirebaseConfigured && !activeUidRef.current),
    []
  );

  const roleTracks = useCallback(() => data.tracks, [data.tracks]);

  const toggleSample = useCallback(
    async (id?: string, restart = false) => {
      const audio = introAudioRef.current;
      if (!audio) return;
      const targetId = id || introStateRef.current.introSongId;
      const item = publishedSongs().find((t) => t.id === targetId);
      if (!item) return;

      if (introStateRef.current.introSongId === targetId && !restart && !audio.paused) {
        audio.pause();
        return;
      }
      const src = getTrackAudioSource(item, mediaURLs);
      if (!src) {
        showToast('Chưa tìm thấy tệp âm thanh trên thiết bị này.');
        return;
      }
      if (introStateRef.current.introSongId !== targetId || audio.src !== src || restart) {
        setIntroSongId(targetId);
        audio.src = src;
        setIntroCurrentTime(0);
        setIntroDuration(item.duration || 24);
      } else if (!activeUidRef.current && audio.currentTime >= guestPreviewSecondsRef.current) {
        audio.currentTime = 0;
        setIntroCurrentTime(0);
      }
      try {
        await audio.play();
        recordPlay(targetId);
      } catch (err) {
        if ((err as DOMException)?.name !== 'AbortError') {
          showToast('Chưa phát được đoạn nhạc thử.');
        }
      }
    },
    [mediaURLs, publishedSongs, recordPlay, showToast]
  );

  const startIntroQueue = useCallback(
    (context: string, songs: Track[], startId: string) => {
      if (!songs.length) return;
      const change = context !== introStateRef.current.introContext;
      setIntroQueue(songs.map((t) => t.id));
      setIntroContext(context);
      void toggleSample(startId, change);
    },
    [toggleSample]
  );

  const stepSample = useCallback(
    (offset: number) => {
      const { introQueue: q, introSongId: sId } = introStateRef.current;
      const idx = q.indexOf(sId);
      if (idx !== -1) {
        void toggleSample(q[(idx + offset + q.length) % q.length], true);
      }
    },
    [toggleSample]
  );

  const seekSample = useCallback(
    (seconds: number) => {
      const audio = introAudioRef.current;
      if (!audio) return;
      const { seconds: safeSec, clamped, limit } = clampPreviewSeekSeconds(
        seconds,
        !activeUidRef.current,
        plansRef.current
      );
      audio.currentTime = safeSec;
      setIntroCurrentTime(safeSec);
      if (clamped) {
        showToast(`Tài khoản chưa đăng nhập chỉ nghe thử tối đa ${limit} giây.`);
      }
    },
    [showToast]
  );

  const closeSample = useCallback(() => {
    const audio = introAudioRef.current;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    setIntroSongId('');
    setIntroQueue([]);
    setIntroContext('');
    setIntroPlaying(false);
    setIntroCurrentTime(0);
  }, []);

  const playTrack = useCallback(
    async (id: string, role: RoleKey) => {
      playerRoleRef.current = role;
      if (role === 'locked') {
        showToast('Tài khoản đang bị tạm khóa.');
        return;
      }
      const audio = playerAudioRef.current;
      if (!audio) return;
      const item = roleTracks().find((t) => t.id === id);
      if (!isPlayable(item)) return;

      if (playerStateRef.current.currentSongId === id && !audio.paused) {
        audio.pause();
        return;
      }
      const src = getTrackAudioSource(item, mediaURLs);
      if (!src) {
        showToast('Tệp chưa có trên thiết bị này.');
        return;
      }
      const guestLimited = role === 'guest' || (isFirebaseConfigured && !activeUidRef.current);
      if (playerStateRef.current.currentSongId !== id || audio.src !== src) {
        setCurrentSongId(id);
        audio.src = src;
        setPlayerCurrentTime(0);
        setPlayerDuration(item.duration || 24);
      } else if (guestLimited && audio.currentTime >= guestPreviewSecondsRef.current) {
        audio.currentTime = 0;
        setPlayerCurrentTime(0);
      }
      try {
        await audio.play();
        recordPlay(id);
      } catch (err) {
        if ((err as DOMException)?.name !== 'AbortError') {
          showToast('Trình duyệt chưa phát được bản ghi này.');
        }
      }
    },
    [mediaURLs, recordPlay, roleTracks, showToast]
  );

  const stepTrack = useCallback(
    (offset: number, role: RoleKey) => {
      playerRoleRef.current = role;
      const list = roleTracks().filter(
        (t) => isPlayable(t) && (t.status === 'approved' || t.id === playerStateRef.current.currentSongId)
      );
      const audio = playerAudioRef.current;
      if (!list.length || !audio) return;
      const curIdx = list.findIndex((t) => t.id === playerStateRef.current.currentSongId);
      const activeIdx = curIdx >= 0 ? curIdx : 0;
      if (list.length === 1 && playerStateRef.current.currentSongId === list[0].id) {
        audio.currentTime = 0;
        if (!audio.paused) return;
      }
      void playTrack(list[(activeIdx + offset + list.length) % list.length].id, role);
    },
    [playTrack, roleTracks]
  );

  const seekTrack = useCallback(
    (fraction: number, track: Track | undefined) => {
      const audio = playerAudioRef.current;
      if (!track || !audio) return;
      const src = getTrackAudioSource(track, mediaURLs);
      if (!src) {
        showToast('Chưa tìm thấy bản thu trên thiết bị.');
        return;
      }
      if (playerStateRef.current.currentSongId !== track.id || audio.src !== src) {
        setCurrentSongId(track.id);
        audio.src = src;
      }
      const guestLimited = isPlayerGuestLimited();
      const rawDur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track.duration || 24;
      const dur = capPreviewDuration(rawDur, guestLimited, plansRef.current);
      const desired = Math.max(0, Math.min(fraction, 1)) * dur;
      const { seconds: safeSec } = clampPreviewSeekSeconds(desired, guestLimited, plansRef.current);
      audio.currentTime = safeSec;
      setPlayerCurrentTime(safeSec);
    },
    [isPlayerGuestLimited, mediaURLs, showToast]
  );

  const setPlayerVolume = useCallback((vol: number) => {
    const audio = playerAudioRef.current;
    if (!audio) return;
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    audio.muted = false;
    audio.volume = clamped / 100;
    setPlayerMuted(false);
    setPlayerVolumeState(clamped);
  }, []);

  const togglePlayerMute = useCallback(() => {
    const audio = playerAudioRef.current;
    if (!audio) return;
    if (playerVolume === 0) {
      audio.volume = 0.7;
      audio.muted = false;
      setPlayerVolumeState(70);
      setPlayerMuted(false);
    } else {
      const next = !audio.muted;
      audio.muted = next;
      setPlayerMuted(next);
    }
  }, [playerVolume]);

  const togglePlayerLoop = useCallback(() => {
    const audio = playerAudioRef.current;
    if (!audio) return;
    const next = !audio.loop;
    audio.loop = next;
    setPlayerLoop(next);
  }, []);

  const toggleVinylMode = useCallback(() => {
    setVinylMode((prev) => {
      const next = !prev;
      showToast(next ? 'Đã bật chế độ đĩa quay.' : 'Đã tắt chế độ đĩa quay.');
      return next;
    });
  }, [showToast]);

  const stopPlayer = useCallback(() => {
    const audio = playerAudioRef.current;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    setCurrentSongId('');
    setPlayerPlaying(false);
    setPlayerCurrentTime(0);
  }, []);

  const stopIntro = useCallback(() => {
    const audio = introAudioRef.current;
    if (!audio) return;
    audio.pause();
    audio.removeAttribute('src');
    setIntroSongId('');
    setIntroPlaying(false);
    setIntroCurrentTime(0);
  }, []);

  const pausePlayer = useCallback(() => playerAudioRef.current?.pause(), []);
  const pauseIntro = useCallback(() => introAudioRef.current?.pause(), []);

  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    const ia = introAudioRef.current ?? new Audio();
    introAudioRef.current = ia;
    const onPlay = () => setIntroPlaying(true);
    const onPause = () => setIntroPlaying(false);
    const onTime = () => {
      const limit = guestPreviewSecondsRef.current;
      if (!activeUidRef.current && ia.currentTime >= limit) {
        ia.pause();
        ia.currentTime = 0;
        setIntroPlaying(false);
        setIntroCurrentTime(0);
        showToast(`Đã hết ${limit} giây nghe thử. Đăng nhập để nghe trọn vẹn bài hát.`);
        return;
      }
      setIntroCurrentTime(ia.currentTime);
    };
    const onMeta = () => {
      if (Number.isFinite(ia.duration) && ia.duration > 0) setIntroDuration(ia.duration);
    };
    const onEnded = () => {
      setIntroPlaying(false);
      const { introQueue: q, introSongId: sId } = introStateRef.current;
      const idx = q.indexOf(sId);
      if (idx !== -1 && idx < q.length - 1) {
        stepSample(1);
      }
    };
    ia.addEventListener('play', onPlay);
    ia.addEventListener('pause', onPause);
    ia.addEventListener('timeupdate', onTime);
    ia.addEventListener('loadedmetadata', onMeta);
    ia.addEventListener('ended', onEnded);
    return () => {
      ia.removeEventListener('play', onPlay);
      ia.removeEventListener('pause', onPause);
      ia.removeEventListener('timeupdate', onTime);
      ia.removeEventListener('loadedmetadata', onMeta);
      ia.removeEventListener('ended', onEnded);
    };
  }, [showToast, stepSample]);

  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    let pa = playerAudioRef.current;
    if (!pa) {
      pa = new Audio();
      pa.volume = 0.85;
      playerAudioRef.current = pa;
    }
    const onPlay = () => setPlayerPlaying(true);
    const onPause = () => setPlayerPlaying(false);
    const onTime = () => {
      const limit = guestPreviewSecondsRef.current;
      if (isPlayerGuestLimited() && pa.currentTime >= limit) {
        pa.pause();
        pa.currentTime = 0;
        setPlayerPlaying(false);
        setPlayerCurrentTime(0);
        showToast(`Khách chỉ nghe thử ${limit} giây. Đăng nhập để nghe toàn bài.`);
        return;
      }
      setPlayerCurrentTime(pa.currentTime);
    };
    const onMeta = () => {
      if (Number.isFinite(pa.duration) && pa.duration > 0) setPlayerDuration(pa.duration);
    };
    const onEnded = () => {
      setPlayerPlaying(false);
    };
    pa.addEventListener('play', onPlay);
    pa.addEventListener('pause', onPause);
    pa.addEventListener('timeupdate', onTime);
    pa.addEventListener('loadedmetadata', onMeta);
    pa.addEventListener('ended', onEnded);
    return () => {
      pa.removeEventListener('play', onPlay);
      pa.removeEventListener('pause', onPause);
      pa.removeEventListener('timeupdate', onTime);
      pa.removeEventListener('loadedmetadata', onMeta);
      pa.removeEventListener('ended', onEnded);
    };
  }, [isPlayerGuestLimited, showToast]);

  const value = useMemo<AudioContextValue>(
    () => ({
      introSongId,
      introPlaying,
      introCurrentTime,
      introDuration,
      introQueue,
      introContext,
      toggleSample,
      startIntroQueue,
      stepSample,
      seekSample,
      closeSample,
      currentSongId,
      playerPlaying,
      playerCurrentTime,
      playerDuration,
      playerVolume,
      playerMuted,
      playerLoop,
      vinylMode,
      toggleVinylMode,
      playTrack,
      stepTrack,
      seekTrack,
      setPlayerVolume,
      togglePlayerMute,
      togglePlayerLoop,
      stopPlayer,
      stopIntro,
      pausePlayer,
      pauseIntro,
    }),
    [
      introSongId,
      introPlaying,
      introCurrentTime,
      introDuration,
      introQueue,
      introContext,
      toggleSample,
      startIntroQueue,
      stepSample,
      seekSample,
      closeSample,
      currentSongId,
      playerPlaying,
      playerCurrentTime,
      playerDuration,
      playerVolume,
      playerMuted,
      playerLoop,
      vinylMode,
      toggleVinylMode,
      playTrack,
      stepTrack,
      seekTrack,
      setPlayerVolume,
      togglePlayerMute,
      togglePlayerLoop,
      stopPlayer,
      stopIntro,
      pausePlayer,
      pauseIntro,
    ]
  );

  return <AudioEngineContext.Provider value={value}>{children}</AudioEngineContext.Provider>;
}
