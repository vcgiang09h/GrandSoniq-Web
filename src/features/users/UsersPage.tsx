import { useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { InitialAvatar } from '@/components/Artwork';
import { DataTable, FilterTabs, SearchField } from '@/components/DataTable';
import { DialogModal, InfoList } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { PageHeader, StatusTag } from '@/components/StatusTag';
import { CreateAccountModal } from '@/features/users/CreateAccountModal';
import { ADMIN_ROLE_LABELS, matchText } from '@/lib/format';
import { useDemoStore } from '@/lib/useDemoStore';
import type { AdminRole, UserRecord } from '@/lib/types';

export function UsersPage() {
  const { role, filter, setFilter, query, setQuery, activeUserId } = useAuth();
  const { data, updateUserAccess } = useDemoStore();

  const [editing, setEditing] = useState<UserRecord | null>(null);
  const [nextRole, setNextRole] = useState<AdminRole>('listener');
  const [nextStatus, setNextStatus] = useState<'active' | 'locked'>('active');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [createOpen, setCreateOpen] = useState(false);

  const people = useMemo(
    () =>
      data.users.filter(
        (u) =>
          matchText(query, u.name, u.id, u.email, ADMIN_ROLE_LABELS[u.role], u.tier) &&
          (filter === 'all' || u.locked === (filter === 'locked'))
      ),
    [data.users, filter, query]
  );

  const openUser = (u: UserRecord) => {
    setEditing(u);
    setNextRole(u.role);
    setNextStatus(u.locked ? 'locked' : 'active');
    setNote(u.note || '');
    setError('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError('');
    const locked = nextStatus === 'locked';
    const trimmed = note.trim();
    if (editing.id === activeUserId && (locked || nextRole !== 'admin')) {
      setError('Giữ quyền truy cập cho tài khoản quản trị hiện tại.');
      return;
    }
    if (locked && !trimmed) {
      setError('Nhập lý do khóa tài khoản.');
      return;
    }
    const changes = [
      editing.locked !== locked ? (locked ? 'Khóa tài khoản' : 'Mở khóa tài khoản') : '',
      editing.role !== nextRole ? `Đổi vai trò thành ${ADMIN_ROLE_LABELS[nextRole]}` : '',
    ].filter(Boolean);

    updateUserAccess(
      editing.id,
      { locked, role: nextRole, note: trimmed },
      changes.join(' · ') || 'Cập nhật tài khoản',
      role
    );
    setEditing(null);
  };

  return (
    <>
      <PageHeader
        title="Người dùng"
        actions={
          role === 'admin' ? (
            <button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>
              <Icon name="plus" />
              Tạo tài khoản
            </button>
          ) : undefined
        }
      />
      <div className="toolbar">
        <FilterTabs
          items={[
            ['all', 'Tất cả'],
            ['active', 'Hoạt động'],
            ['locked', 'Đã khóa'],
          ]}
          value={filter}
          onChange={setFilter}
        />
        <SearchField placeholder="Tên, email hoặc mã tài khoản" value={query} onChange={setQuery} />
      </div>
      <DataTable
        columns={[
          { label: 'Tài khoản', width: 34 },
          { label: 'Vai trò', width: 19, cls: 'medium' },
          { label: 'Gói nhạc', width: 13, cls: 'optional' },
          { label: 'Trạng thái', width: 17, cls: 'medium' },
          { label: 'Thao tác', width: 17 },
        ]}
        rows={people.map((u) => [
          <button key={u.id} type="button" className="song-info" onClick={() => openUser(u)}>
            <InitialAvatar
              name={u.name}
              src={u.avatarUrl}
              size={40}
              fallbackToLogo={u.role === 'listener'}
            />
            <span className="grow">
              <b className="cut">{u.name}</b>
              <span className="sub cut">{u.email}</span>
            </span>
          </button>,
          ADMIN_ROLE_LABELS[u.role],
          u.tier,
          <StatusTag key="st" code={u.locked ? 'locked' : 'active'} />,
          <button key="act" type="button" className="btn small" onClick={() => openUser(u)}>
            Quản lý
          </button>,
        ])}
      />

      <DialogModal open={!!editing} title="Quản lý tài khoản" onClose={() => setEditing(null)}>
        {editing ? (
          <form onSubmit={handleSave}>
            <div className="form-grid">
              <InfoList
                rows={[
                  ['Người dùng', `${editing.name} · ${editing.id}`],
                  ['Email', editing.email],
                  ['Gói nghe nhạc', editing.tier],
                ]}
              />
              <label className="field">
                Vai trò
                <select value={nextRole} onChange={(e) => setNextRole(e.target.value as AdminRole)}>
                  {Object.entries(ADMIN_ROLE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                Trạng thái
                <select value={nextStatus} onChange={(e) => setNextStatus(e.target.value as 'active' | 'locked')}>
                  <option value="active">Đang hoạt động</option>
                  <option value="locked">Đã khóa</option>
                </select>
              </label>
              <label className="field">
                Ghi chú xử lý
                <textarea maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} />
              </label>
            </div>
            {error ? <p className="error" role="alert">{error}</p> : null}
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setEditing(null)}>
                Hủy
              </button>
              <button type="submit" className="btn primary">
                Lưu thay đổi
              </button>
            </div>
          </form>
        ) : null}
      </DialogModal>

      <CreateAccountModal open={createOpen} defaultRole="listener" onClose={() => setCreateOpen(false)} />
    </>
  );
}
