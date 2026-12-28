import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { checkPerm } from '@/auth/permissions';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { EmptyState, PageHeader, StatusTag } from '@/components/StatusTag';
import { useDemoStore } from '@/lib/useDemoStore';

export function RoomsPage() {
  const { role } = useAuth();
  const { data, createRoom, closeRoom } = useDemoStore();
  const canCreate = checkPerm('CREATE_LIVE_JAM', role, data.plans).ok;
  const isAdmin = role === 'admin';
  const approved = data.tracks.filter((t) => t.status === 'approved');

  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [songId, setSongId] = useState(approved[0]?.id || 't0');
  const [error, setError] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const tn = name.trim();
    if (!tn) {
      setError('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    createRoom(tn, songId, role);
    setOpen(false);
    setName('');
    setError('');
  };

  return (
    <>
      <PageHeader
        title="Phòng nghe chung"
        actions={
          canCreate ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setError('');
                setName('');
                setSongId(approved[0]?.id || 't0');
                setOpen(true);
              }}
            >
              <Icon name="plus" />
              Tạo phòng mới
            </button>
          ) : undefined
        }
      />
      <p className="role-note">
        {isAdmin
          ? 'Quản trị viên có thể theo dõi và đóng các phòng vi phạm quy định.'
          : canCreate
            ? 'Gói Premium cho phép bạn tạo phòng nghe chung và mời bạn bè cùng thưởng thức.'
            : 'Bạn có thể tham gia phòng đang mở. Nâng cấp Premium để tạo phòng mới.'}
      </p>
      {data.rooms.length ? (
        <div className="room-grid">
          {data.rooms.map((r) => (
            <article key={r.id} className="room-card">
              <header className="line" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                <h3>{r.name}</h3>
                <StatusTag code={r.active ? 'active' : 'removed'} />
              </header>
              <div className="room-meta">
                Chủ phòng: <b>{r.host}</b>
                <br />
                Đang phát: {r.track}
                <br />
                Thành viên: {r.members}/{r.maxMembers}
              </div>
              {isAdmin && r.active ? (
                <div className="tools row-actions-inline">
                  <button type="button" className="btn small danger" onClick={() => closeRoom(r.id, false, role)}>
                    Đóng phòng
                  </button>
                  <RowMenu
                    items={[
                      { label: 'Đóng phòng', danger: true, onClick: () => closeRoom(r.id, false, role) },
                      { label: 'Đóng & khóa chủ phòng', danger: true, onClick: () => closeRoom(r.id, true, role) },
                    ]}
                  />
                </div>
              ) : null}
            </article>
          ))}
        </div>
      ) : (
        <EmptyState message="Chưa có phòng nghe nào đang mở." />
      )}

      <DialogModal open={open} title="Tạo phòng nghe chung" onClose={() => setOpen(false)}>
        <form onSubmit={handleCreate}>
          <div className="form-grid">
            <label className="field">
              Tên phòng
              <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
            </label>
            <label className="field">
              Bài hát mở đầu
              <select value={songId} onChange={(e) => setSongId(e.target.value)}>
                {approved.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error ? <p className="error" role="alert">{error}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Mở phòng
            </button>
          </div>
        </form>
      </DialogModal>
    </>
  );
}
