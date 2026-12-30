import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary } from '@/auth/permissions';
import { Artwork } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu, type RowMenuItem } from '@/components/RowMenu';
import { EmptyState, TierPill } from '@/components/StatusTag';
import { useOptionalOpenDetail } from '@/features/detail/detailNavContext';
import { ShareSongModal } from '@/features/player/ShareSongModal';
import { formatTime, num } from '@/lib/format';
import { toGenreDetailTarget } from '@/lib/genres';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { Track } from '@/lib/types';

/**
 * Danh sách bài hát theo bố cục gọn sạch tham khảo Spotify:
 * `# | Bài hát | Thể loại | Lượt nghe | Thời lượng (kèm nút Thích + menu thao tác thực tế)`
 *
 * Chỉ cung cấp các thao tác có thật trong hệ thống GrandSoniq:
 * - Phát / Tạm dừng
 * - Thêm vào / Bỏ khỏi Yêu thích
 * - Thêm vào Playlist cá nhân
 * - Xem chi tiết & thông tin bài hát
 * - Chia sẻ tên bài hát & nghệ sĩ
 */
export function TrackListTable({
  tracks,
  onInspectTrack,
  onBrowseGenre,
  emptyMessage = 'Chưa có bài hát nào.',
  removeFavoriteOnly = false,
}: {
  tracks: Track[];
  onInspectTrack?: (trackId: string) => void;
  onBrowseGenre?: (track: Track) => void;
  emptyMessage?: string;
  removeFavoriteOnly?: boolean;
}) {
  const { role, navigate } = useAuth();
  const { data, artistName, toggleFavorite, addSongToPlaylist } = useDemoStore();
  const { currentSongId, playerPlaying, playTrack } = useAudio();
  const openDetail = useOptionalOpenDetail();
  const handleBrowseGenre =
    onBrowseGenre ??
    (openDetail
      ? (track: Track) => openDetail(toGenreDetailTarget({ id: track.genreId, name: track.genre }))
      : undefined);
  const [playlistTarget, setPlaylistTarget] = useState<Track | null>(null);
  const [shareTarget, setShareTarget] = useState<Track | null>(null);

  const s = accessSummary(role);
  const canSaveLibrary = !s.isLocked && s.roleKey !== 'guest' && !s.isRestrictedDiscoveryLibrary;

  if (!tracks.length) {
    return <EmptyState message={emptyMessage} />;
  }

  return (
    <>
      <div className="sp-tracklist" role="table" aria-label="Danh sách bài hát">
        <div className="sp-track-head" role="row">
          <span className="sp-col-idx" role="columnheader">#</span>
          <span className="sp-col-title" role="columnheader">Bài hát</span>
          <span className="sp-col-genre" role="columnheader">Thể loại</span>
          <span className="sp-col-plays" role="columnheader">Lượt nghe</span>
          <span className="sp-col-dur" role="columnheader" aria-label="Thời lượng">
            <Icon name="clock" />
          </span>
        </div>

        <div className="sp-track-body" role="rowgroup">
          {tracks.map((t, idx) => {
            const isCurrent = currentSongId === t.id;
            const isPlaying = isCurrent && playerPlaying;
            const isFav = data.favorites.includes(t.id);

            const menuItems: RowMenuItem[] = [
              {
                label: isPlaying ? 'Tạm dừng' : 'Phát ngay',
                onClick: () => void playTrack(t.id, role),
              },
            ];

            if (canSaveLibrary) {
              menuItems.push({
                label: isFav ? 'Bỏ khỏi Yêu thích' : 'Thêm vào Yêu thích',
                onClick: () => toggleFavorite(t.id, role),
              });
              menuItems.push({
                label: 'Thêm vào playlist...',
                onClick: () => setPlaylistTarget(t),
              });
            }

            if (onInspectTrack) {
              menuItems.push({
                label: 'Xem chi tiết & lời bài hát',
                onClick: () => onInspectTrack(t.id),
              });
            }

            menuItems.push({
              label: 'Chia sẻ bài hát...',
              onClick: () => setShareTarget(t),
            });

            return (
              <div
                key={t.id}
                role="row"
                className={`sp-track-row ${isCurrent ? 'is-current' : ''} ${isPlaying ? 'is-playing' : ''}`.trim()}
                onDoubleClick={() => void playTrack(t.id, role)}
              >
                <div className="sp-col-idx" role="cell">
                  <span className="sp-idx-num">{idx + 1}</span>
                  <button
                    type="button"
                    className="sp-idx-play"
                    aria-label={isPlaying ? `Tạm dừng ${t.name}` : `Phát ${t.name}`}
                    onClick={() => void playTrack(t.id, role)}
                  >
                    <Icon name={isPlaying ? 'pause' : 'play'} />
                  </button>
                </div>

                <div className="sp-col-title" role="cell">
                  <Artwork item={t} />
                  <div className="grow">
                    <div className="sp-title-line">
                      {onInspectTrack ? (
                        <button
                          type="button"
                          className="sp-title-btn cut"
                          onClick={() => onInspectTrack(t.id)}
                        >
                          {t.name}
                        </button>
                      ) : (
                        <b className="cut">{t.name}</b>
                      )}
                      {t.isPremium ? <TierPill tone="lime">PRO</TierPill> : null}
                    </div>
                    <small className="sub cut">{artistName(t)}</small>
                  </div>
                </div>

                <div className="sp-col-genre cut" role="cell">
                  {t.genre && handleBrowseGenre ? (
                    <button
                      type="button"
                      className="sp-genre-link cut"
                      onClick={() => handleBrowseGenre(t)}
                    >
                      {t.genre}
                    </button>
                  ) : (
                    t.genre || '—'
                  )}
                </div>

                <div className="sp-col-plays" role="cell">
                  {num(t.plays)}
                </div>

                <div className="sp-col-dur" role="cell">
                  {canSaveLibrary ? (
                    <button
                      type="button"
                      className={`icon-btn sp-fav-btn ${isFav ? 'on' : ''}`.trim()}
                      title={removeFavoriteOnly ? 'Bỏ khỏi Yêu thích' : isFav ? 'Bỏ thích' : 'Yêu thích'}
                      aria-label={isFav ? `Bỏ thích ${t.name}` : `Yêu thích ${t.name}`}
                      onClick={() => toggleFavorite(t.id, role)}
                    >
                      <Icon name="heart" />
                    </button>
                  ) : null}
                  <span className="sp-dur-text">
                    {t.duration && t.duration > 0 ? formatTime(t.duration) : '—'}
                  </span>
                  <RowMenu items={menuItems} label={`Thao tác cho ${t.name}`} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <DialogModal
        open={Boolean(playlistTarget)}
        title={playlistTarget ? `Thêm "${playlistTarget.name}" vào playlist` : ''}
        onClose={() => setPlaylistTarget(null)}
      >
        {playlistTarget ? (
          data.userPlaylists.length ? (
            <div className="sp-pl-picker">
              {data.userPlaylists.map((pl) => {
                const alreadyIn = pl.songs.includes(playlistTarget.id);
                return (
                  <button
                    key={pl.id}
                    type="button"
                    className="sp-pl-option"
                    disabled={alreadyIn}
                    onClick={() => {
                      addSongToPlaylist(pl.id, playlistTarget.id, role);
                      setPlaylistTarget(null);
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
            <div className="form-grid">
              <EmptyState message="Bạn chưa có playlist nào." />
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn primary"
                  onClick={() => {
                    setPlaylistTarget(null);
                    navigate('library');
                  }}
                >
                  Tới Thư viện để tạo playlist
                </button>
              </div>
            </div>
          )
        ) : null}
      </DialogModal>

      <ShareSongModal
        open={Boolean(shareTarget)}
        track={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </>
  );
}
