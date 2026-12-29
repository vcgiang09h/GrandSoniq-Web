import type { Track } from '@/lib/types';

/**
 * Tạo đường dẫn chia sẻ Web thực tế cho bài hát hoặc album.
 * Khi mở lại URL này trên GrandSoniq Web, ứng dụng tự mở chi tiết đúng bài hát (`?song=<id>`).
 */
export function buildSongShareUrl(trackId: string): string {
  if (typeof window === 'undefined') {
    return `#free/home?song=${encodeURIComponent(trackId)}`;
  }
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?song=${encodeURIComponent(trackId)}`;
}

export function buildSongShareText(track: Track, artistDisplay: string): string {
  const artistPart = artistDisplay ? ` — ${artistDisplay}` : '';
  return `Đang nghe "${track.name}"${artistPart} trên GrandSoniq`;
}

export function readSharedSongIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const direct = params.get('song')?.trim();
    if (direct) return direct;
    const hashQuery = window.location.hash.split('?')[1];
    if (hashQuery) {
      return new URLSearchParams(hashQuery).get('song')?.trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

export function clearSharedSongParamFromUrl(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('song')) {
      url.searchParams.delete('song');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // ignore URL manipulation issues
  }
}

export function canUseNativeShare(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}
