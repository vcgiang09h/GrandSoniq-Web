import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { FilterTabs } from '@/components/DataTable';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { EmptyState, PageHeader } from '@/components/StatusTag';
import { CLOUDINARY_FOLDERS } from '@/lib/cloudinary';
import { uid } from '@/lib/format';
import type { DetailTarget } from '@/features/detail/types';
import type { EditorialList, Track } from '@/lib/types';
import { useDemoStore } from '@/lib/useDemoStore';

export function PlaylistEditModal({ list, onClose }: { list: EditorialList | null; onClose: () => void }) {
  const { role } = useAuth();
  const { data, saveEditorialList, saveFiles } = useDemoStore();
  const [name, setName] = useState(list?.name || '');
  const [artIndex, setArtIndex] = useState(list?.art ?? 0);
  const [enabled, setEnabled] = useState(list?.enabled ?? true);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  if (!list) return <DialogModal open={false} title="" onClose={onClose} children={null} />;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const tn = name.trim();
      if (!tn) throw new Error('Hãy nhập đầy đủ nội dung bắt buộc.');
      if (!enabled && list.id === data.spotlight) {
        throw new Error('Chọn playlist tiêu điểm khác trước khi ẩn.');
      }
      let nextCover: string | null = artIndex === list.art ? (list.cover ?? null) : null;
      if (coverFile) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(coverFile.type) || coverFile.size > 12 * 1024 * 1024) {
          throw new Error('Chọn ảnh JPG, PNG hoặc WebP dưới 12 MB.');
        }
        const bitmap = await createImageBitmap(coverFile);
        bitmap.close();
        nextCover = uid();
        const remoteUrls = await saveFiles([[nextCover, coverFile]], CLOUDINARY_FOLDERS.playlistCovers);
        nextCover = remoteUrls.get(nextCover) ?? nextCover;
      }
      saveEditorialList(list.id, { name: tn, enabled, art: artIndex, cover: nextCover }, role);
      setBusy(false);
      onClose();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Không thể lưu thay đổi.');
    }
  };

  return (
    <DialogModal open={!!list} title="Biên tập playlist" onClose={onClose} busy={busy}>
      <form onSubmit={handleSave}>
        <div className="form-grid">
          <label className="field">
            Tên playlist
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
          </label>
          <label className="field">
            Tải ảnh lên
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setCoverFile(f);
                if (preview) URL.revokeObjectURL(preview);
                setPreview(f ? URL.createObjectURL(f) : '');
              }}
            />
            {preview ? <img className="form-preview" alt="Ảnh xem trước" src={preview} /> : null}
          </label>
          <div className="field">
            Bìa có sẵn
            <div className="art-choices">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <label key={i}>
                  <input type="radio" name="art" aria-label={`Bìa ${i + 1}`} checked={artIndex === i} onChange={() => setArtIndex(i)} />
                  <Artwork item={{ art: i }} />
                </label>
              ))}
            </div>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            Hiển thị trên trang khám phá
          </label>
        </div>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <div className="modal-actions">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            Lưu playlist
          </button>
        </div>
      </form>
    </DialogModal>
  );
}

function SpotlightForm({ onClose }: { onClose: () => void }) {
  const { role } = useAuth();
  const { data, visibleLists, updateSpotlight } = useDemoStore();
  const enabledLists = visibleLists().filter((l) => l.enabled);
  const [selected, setSelected] = useState(data.spotlight);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const target = enabledLists.find((l) => l.id === selected);
    if (!target) return;
    updateSpotlight(selected, role);
    onClose();
  };

  return (
    <DialogModal open={true} title="Playlist tiêu điểm" onClose={onClose}>
      <form onSubmit={handleSave}>
        <label className="field">
          Trên trang khám phá
          <select value={selected} onChange={(e) => setSelected(e.target.value)}>
            {enabledLists.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn primary">
            Xuất bản
          </button>
        </div>
      </form>
    </DialogModal>
  );
}

export function SpotlightModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) {
    return <DialogModal open={false} title="Playlist tiêu điểm" onClose={onClose} children={null} />;
  }
  return <SpotlightForm onClose={onClose} />;
}

export function CurationPage({
  onEditPlaylist,
  onOpenSpotlight,
  onOpenDetail,
}: {
  onEditPlaylist: (id: string) => void;
  onOpenSpotlight: () => void;
  onOpenDetail?: (target: DetailTarget) => void;
}) {
  const { role, curationTab, setCurationTab } = useAuth();
  const {
    data,
    artistName,
    visibleLists,
    reorderEditorialLists,
    reorderRanking,
    addToRanking,
    removeFromRanking,
    showToast,
  } = useDemoStore();
  const [addOpen, setAddOpen] = useState(false);
  const [addSongId, setAddSongId] = useState('');

  const isLists = curationTab === 'lists';
  const lists = visibleLists();
  const chartSongs = data.ranking
    .map((id) => data.tracks.find((t) => t.id === id))
    .filter((t): t is Track => !!t && t.status === 'approved');
  const availableToAdd = data.tracks.filter(
    (t) => t.kind === 'Bài hát' && t.status === 'approved' && !data.ranking.includes(t.id)
  );

  const reorder = (id: string, dir: -1 | 1) => {
    const items = isLists ? [...lists] : [...chartSongs];
    const i = items.findIndex((t) => t.id === id);
    const next = i + dir;
    if (i < 0 || !items[next]) return;
    const item = items[i];
    [items[i], items[next]] = [items[next], items[i]];
    const orderedIds = items.map((t) => t.id);
    if (isLists) {
      reorderEditorialLists(orderedIds, item.name, next + 1, role);
    } else {
      reorderRanking(orderedIds, item.name, next + 1, role);
    }
  };

  const openAdd = () => {
    if (!availableToAdd.length) {
      showToast('Tất cả bài hát đã duyệt đều có trong bảng xếp hạng.');
      return;
    }
    setAddSongId(availableToAdd[0].id);
    setAddOpen(true);
  };

  const handleAddChart = (e: React.FormEvent) => {
    e.preventDefault();
    const target = data.tracks.find((t) => t.id === addSongId);
    if (!target) return;
    addToRanking(addSongId, role);
    setAddOpen(false);
  };

  const items = isLists ? lists : chartSongs;

  return (
    <>
      <PageHeader
        title="Trang khám phá"
        actions={
          isLists ? (
            <button type="button" className="btn primary" onClick={onOpenSpotlight}>
              <Icon name="edit" />
              Chọn tiêu điểm
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={openAdd}>
              <Icon name="plus" />
              Thêm bài hát
            </button>
          )
        }
      />
      <FilterTabs
        items={[
          ['lists', 'Playlist nổi bật'],
          ['ranking', 'Bảng xếp hạng'],
        ]}
        value={curationTab}
        onChange={(v) => setCurationTab(v as 'lists' | 'ranking')}
      />
      {items.length ? (
        items.map((item, i) => (
          <div key={item.id} className="history">
            <small>{i + 1}</small>
            <Artwork item={item} />
            <div className="grow">
              {onOpenDetail ? (
                <button
                  type="button"
                  className="cut title-link"
                  onClick={() => onOpenDetail({ type: isLists ? 'playlist' : 'song', id: item.id })}
                >
                  {item.name}
                </button>
              ) : (
                <strong>{item.name}</strong>
              )}
              <span className="sub">
                {isLists
                  ? item.id === data.spotlight
                    ? 'Tiêu điểm'
                    : (item as EditorialList).enabled
                      ? 'Đang hiển thị'
                      : 'Đã ẩn'
                  : artistName(item as Track)}
              </span>
            </div>
            {i > 0 ? (
              <button type="button" className="icon-btn" title="Chuyển lên" aria-label="Chuyển lên" onClick={() => reorder(item.id, -1)}>
                <Icon name="up" />
              </button>
            ) : null}
            {i + 1 < items.length ? (
              <button type="button" className="icon-btn" title="Chuyển xuống" aria-label="Chuyển xuống" onClick={() => reorder(item.id, 1)}>
                <Icon name="down" />
              </button>
            ) : null}
            {isLists ? (
              <button type="button" className="btn small" onClick={() => onEditPlaylist(item.id)}>
                Sửa
              </button>
            ) : (
              <button
                type="button"
                className="icon-btn"
                title="Bỏ khỏi bảng xếp hạng"
                aria-label="Bỏ khỏi bảng xếp hạng"
                onClick={() => removeFromRanking(item.id, role)}
              >
                <Icon name="close" />
              </button>
            )}
          </div>
        ))
      ) : (
        <EmptyState />
      )}

      <DialogModal open={addOpen} title="Thêm vào bảng xếp hạng" onClose={() => setAddOpen(false)}>
        <form onSubmit={handleAddChart}>
          <label className="field">
            Bài hát
            <select value={addSongId} onChange={(e) => setAddSongId(e.target.value)}>
              {availableToAdd.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {artistName(t)}
                </option>
              ))}
            </select>
          </label>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setAddOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Thêm bài
            </button>
          </div>
        </form>
      </DialogModal>
    </>
  );
}
