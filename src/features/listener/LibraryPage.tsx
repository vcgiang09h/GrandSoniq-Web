import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { InitialAvatar } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { EmptyState, PageHeader, SectionBlock } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';
import type { PlaylistAccess, UserPlaylist } from '@/lib/types';

const ACCESS_LABELS: Record<PlaylistAccess, string> = {
  public: 'Công khai',
  link: 'Chỉ người có liên kết',
  private: 'Riêng tư',
  collab: 'Cộng tác',
};

export function LibraryPage({
  onInspectTrack,
  onOpenDetail,
}: {
  onInspectTrack?: (trackId: string) => void;
  onOpenDetail?: (target: DetailTarget) => void;
}) {
  const { role } = useAuth();
  const { data, createUserPlaylist, updateUserPlaylist, toggleFollowArtist, toggleFollowPublisher } = useDemoStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<UserPlaylist | null>(null);
  const [name, setName] = useState('');
  const [access, setAccess] = useState<PlaylistAccess>('private');
  const [error, setError] = useState('');

  if (role === 'guest') {
    return (
      <>
        <PageHeader title="Thư viện" />
        <EmptyState message="Hãy đăng nhập để lưu bài hát yêu thích và tạo playlist cá nhân." />
      </>
    );
  }

  const favSongs = data.tracks.filter((t) => data.favorites.includes(t.id) && t.status === 'approved');
  const followedArtists = data.artists.filter((a) => (data.followingArtistIds ?? []).includes(a.id));
  const followedPublishers = data.companies.filter((c) => (data.followingPublisherIds ?? []).includes(c.id));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const tn = name.trim();
    if (!tn) {
      setError('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    createUserPlaylist(tn, access, role);
    setCreateOpen(false);
    setName('');
    setError('');
  };

  const handleEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const tn = name.trim();
    if (!tn) {
      setError('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    updateUserPlaylist(editing.id, tn, access, role);
    setEditing(null);
    setError('');
  };

  return (
    <>
      <PageHeader
        title="Thư viện cá nhân"
        actions={
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              setName('');
              setAccess('private');
              setError('');
              setCreateOpen(true);
            }}
          >
            <Icon name="plus" />
            Tạo playlist mới
          </button>
        }
      />

      <SectionBlock title={`Playlist của tôi (${data.userPlaylists.length})`}>
        <div className="lib-grid">
          {data.userPlaylists.map((pl) => (
            <article key={pl.id} className="lib-card">
              <h3>{pl.name}</h3>
              <small>
                {ACCESS_LABELS[pl.access] || 'Riêng tư'} · {pl.songs.length} bài hát
              </small>
              <div className="tools">
                {onOpenDetail ? (
                  <button
                    type="button"
                    className="btn small primary"
                    onClick={() => onOpenDetail({ type: 'playlist', id: pl.id })}
                  >
                    Xem playlist
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    setEditing(pl);
                    setName(pl.name);
                    setAccess(pl.access);
                    setError('');
                  }}
                >
                  Đổi quyền truy cập
                </button>
              </div>
            </article>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title={`Bài hát yêu thích (${favSongs.length})`}>
        <TrackListTable
          tracks={favSongs}
          onInspectTrack={onInspectTrack}
          removeFavoriteOnly
          emptyMessage="Chưa có bài hát yêu thích nào."
        />
      </SectionBlock>

      <SectionBlock title={`Nghệ sĩ đang theo dõi (${followedArtists.length})`}>
        {followedArtists.length ? (
          <div className="pub-roster-grid">
            {followedArtists.map((a) => (
              <article key={a.id} className="pub-artist-card">
                <button
                  type="button"
                  className="pub-artist-avatar"
                  onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
                >
                  <InitialAvatar name={a.name} src={a.cover} size={84} />
                </button>
                <div className="pub-artist-name-row">
                  <button
                    type="button"
                    className="title-link cut"
                    onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
                  >
                    {a.name}
                  </button>
                </div>
                <button type="button" className="btn small" onClick={() => toggleFollowArtist(a.id, role)}>
                  Đang theo dõi
                </button>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState message="Bạn chưa theo dõi nghệ sĩ nào." />
        )}
      </SectionBlock>

      <SectionBlock title={`Nhà phát hành đang theo dõi (${followedPublishers.length})`}>
        {followedPublishers.length ? (
          <div className="lib-grid">
            {followedPublishers.map((c) => (
              <article key={c.id} className="lib-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <InitialAvatar name={c.name} src={c.logoUrl} size={44} />
                  <div className="grow">
                    <h3>{c.name}</h3>
                    <small>{c.rep || 'Nhà phát hành'}</small>
                  </div>
                </div>
                <div className="tools">
                  {onOpenDetail ? (
                    <button
                      type="button"
                      className="btn small primary"
                      onClick={() => onOpenDetail({ type: 'publisher', id: c.id })}
                    >
                      Xem chi tiết
                    </button>
                  ) : null}
                  <button type="button" className="btn small" onClick={() => toggleFollowPublisher(c.id, role)}>
                    Đang theo dõi
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState message="Bạn chưa theo dõi nhà phát hành nào." />
        )}
      </SectionBlock>

      <DialogModal open={createOpen} title="Tạo playlist mới" onClose={() => setCreateOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-grid">
            <label className="field">
              Tên playlist
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
            </label>
            <label className="field">
              Quyền truy cập
              <select value={access} onChange={(e) => setAccess(e.target.value as PlaylistAccess)}>
                <option value="public">Công khai</option>
                <option value="link">Chỉ người có liên kết</option>
                <option value="private">Riêng tư</option>
                <option value="collab">Cộng tác</option>
              </select>
            </label>
          </div>
          {error ? <p className="error" role="alert">{error}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setCreateOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Tạo playlist
            </button>
          </div>
        </form>
      </DialogModal>

      <DialogModal open={!!editing} title="Quyền truy cập playlist" onClose={() => setEditing(null)}>
        <form onSubmit={handleEdit}>
          <div className="form-grid">
            <label className="field">
              Tên playlist
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
            </label>
            <label className="field">
              Ai có thể xem / chỉnh sửa
              <select value={access} onChange={(e) => setAccess(e.target.value as PlaylistAccess)}>
                <option value="public">Công khai</option>
                <option value="link">Chỉ người có liên kết</option>
                <option value="private">Riêng tư</option>
                <option value="collab">Cộng tác</option>
              </select>
            </label>
          </div>
          {error ? <p className="error" role="alert">{error}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setEditing(null)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Lưu
            </button>
          </div>
        </form>
      </DialogModal>
    </>
  );
}
