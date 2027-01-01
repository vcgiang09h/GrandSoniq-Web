import { useMemo, useState } from 'react';
import { canModerateRole } from '@/auth/permissions';
import { useAuth } from '@/auth/useAuth';
import { DialogModal } from '@/components/DialogModal';
import { GenreShowcaseGrid } from '@/components/GenreShowcaseGrid';
import { Icon } from '@/components/Icons';
import { PageHeader } from '@/components/StatusTag';
import type { DetailTarget } from '@/features/detail/types';
import { resolveGenreCatalog, toGenreDetailTarget } from '@/lib/genres';
import { useDemoStore } from '@/lib/useDemoStore';

export function GenresPage({
  onOpenDetail,
}: {
  onOpenDetail?: (target: DetailTarget) => void;
}) {
  const { role } = useAuth();
  const { data, createGenre, deleteGenre } = useDemoStore();
  const isAdmin = role === 'admin';

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const genreCatalog = useMemo(
    () =>
      resolveGenreCatalog(data.genres, data.tracks, data.artists, {
        includeUnapproved: canModerateRole(role),
      }),
    [data.artists, data.genres, data.tracks, role]
  );

  const managedGenreIds = useMemo(() => new Set(data.genres.map((g) => g.id)), [data.genres]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const tn = name.trim();
      if (!tn) throw new Error('Hãy nhập đầy đủ nội dung bắt buộc.');
      createGenre(tn, role);
      setOpen(false);
      setName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể thêm thể loại.');
    }
  };

  return (
    <>
      <PageHeader
        title="Quản lý thể loại"
        actions={
          isAdmin ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setError('');
                setName('');
                setOpen(true);
              }}
            >
              <Icon name="plus" />
              Thêm thể loại
            </button>
          ) : undefined
        }
      />
      <p className="role-note">Nhấn vào thể loại để xem danh sách bài hát. Không thể xóa thể loại khi vẫn còn bài hát đang sử dụng.</p>
      <GenreShowcaseGrid
        genres={genreCatalog}
        showCounts
        onSelectGenre={(g) => onOpenDetail?.(toGenreDetailTarget(g))}
        onDeleteGenre={
          isAdmin
            ? (g) => {
                if (managedGenreIds.has(g.id)) deleteGenre(g.id, role);
              }
            : undefined
        }
      />

      <DialogModal open={open} title="Thêm thể loại" onClose={() => setOpen(false)}>
        <form onSubmit={handleSave}>
          <label className="field">
            Tên thể loại
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
          </label>
          {error ? <p className="error" role="alert">{error}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setOpen(false)}>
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
