import { useState } from 'react';
import { useDemoStore } from '@/lib/useDemoStore';
import { getInitials } from '@/lib/format';
import { isRealImageUrl } from '@/lib/repositories/converters';
import type { RoleKey, Track } from '@/lib/types';
import { isPlayable } from '@/lib/trend';
import { useAudio } from '@/lib/useAudio';
import { Icon } from '@/components/Icons';

export interface ArtworkSource {
  photo?: number;
  art?: number;
  cover?: string | null;
  name?: string;
}

/**
 * Quy tắc Avatar & Hình ảnh toàn hệ thống:
 * - Bỏ qua ảnh rỗng hoặc ảnh placeholder mặc định (`logo.svg`, `logo.png`, `member-avatar`, `default_avatar`, `avatar_default`).
 * - Với `photo` (user / editor / admin / artist chưa có avatar thật): hiển thị `InitialAvatar`, KHÔNG dùng sprite/logo thay thế.
 * - Với bài hát (`art`): ưu tiên `song.cover` -> `artist.avatar_url` thật -> `publisher.logo_url` thật -> sprite nền.
 */
export function Artwork({ item, className = '' }: { item: ArtworkSource; className?: string }) {
  const { mediaURLs } = useDemoStore();
  const isFace = Number.isInteger(item.photo);
  const rawCover = item.cover && isRealImageUrl(item.cover) ? item.cover : undefined;
  const resolvedSrc = rawCover
    ? rawCover.startsWith('http://') || rawCover.startsWith('https://')
      ? rawCover
      : mediaURLs.get(rawCover)
    : undefined;

  if (isFace) {
    return <InitialAvatar name={item.name || 'A'} src={resolvedSrc} size={40} className={className} />;
  }

  const i = item.art ?? 0;
  const sprite = i < 6 ? 'covers' : 'land';
  const index = i < 6 ? i : i - 6;
  const cols = sprite === 'land' ? 2 : 3;

  return (
    <span
      aria-hidden="true"
      className={`art ${className}`.trim()}
      style={{
        backgroundColor: 'var(--art-bg, #303b32)',
        backgroundImage: resolvedSrc ? 'none' : `var(--${sprite})`,
        backgroundSize: `${cols * 100}% 200%`,
        backgroundPosition: `${((index % cols) * 100) / (cols - 1)}% ${index >= cols ? 100 : 0}%`,
      }}
    >
      {resolvedSrc ? <img alt="" src={resolvedSrc} /> : null}
    </span>
  );
}

export function InitialAvatar({
  name,
  src,
  size = 40,
  className = '',
  fallbackToLogo = false,
}: {
  name: string;
  src?: string | null;
  size?: number;
  className?: string;
  fallbackToLogo?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const validSrc = src && isRealImageUrl(src) && failedSrc !== src ? src : undefined;

  if (validSrc) {
    return (
      <span
        className={`avatar-init has-img ${className}`.trim()}
        style={{ ['--size' as string]: `${size}px` }}
        aria-hidden="true"
      >
        <img
          src={validSrc}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(validSrc)}
        />
      </span>
    );
  }

  if (fallbackToLogo) {
    return (
      <span
        className={`avatar-init has-img avatar-logo-fallback ${className}`.trim()}
        style={{ ['--size' as string]: `${size}px` }}
        aria-hidden="true"
      >
        <img src="/assets/logo.png" alt="" />
      </span>
    );
  }

  return (
    <span
      className={`avatar-init ${className}`.trim()}
      style={{ ['--size' as string]: `${size}px` }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}

export function PlayArt({ item, role }: { item: Track; role: RoleKey }) {
  const { currentSongId, playerPlaying, playTrack } = useAudio();
  if (!isPlayable(item)) return <Artwork item={item} />;
  const active = playerPlaying && currentSongId === item.id;
  return (
    <button
      type="button"
      className="play-art"
      aria-label={`Nghe thử ${item.name}`}
      aria-pressed={active}
      onClick={(e) => {
        e.stopPropagation();
        void playTrack(item.id, role);
      }}
    >
      <Artwork item={item} />
      <span className="listen-icon">
        <Icon name={active ? 'pause' : 'play'} />
      </span>
    </button>
  );
}
