import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { InitialAvatar } from '@/components/Artwork';
import { DataTable } from '@/components/DataTable';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { EmptyState, PageHeader, SectionBlock, StatusTag, TierPill } from '@/components/StatusTag';
import { CreateAccountModal } from '@/features/users/CreateAccountModal';
import { num } from '@/lib/format';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';
import type { Company } from '@/lib/types';

export function CompanyModal({ company, onClose }: { company: Company | null; onClose: () => void }) {
  const { role } = useAuth();
  const { saveCompany } = useDemoStore();
  const [name, setName] = useState(company?.name || '');
  const [rep, setRep] = useState(company?.rep || '');
  const [active, setActive] = useState(company?.active ?? true);
  const [error, setError] = useState('');

  if (!company) return <DialogModal open={false} title="" onClose={onClose} children={null} />;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const tn = name.trim();
    const tr = rep.trim();
    if (!tn || !tr) {
      setError('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    saveCompany(company.id, { name: tn, rep: tr, active }, role);
    onClose();
  };

  return (
    <DialogModal open={!!company} title="Đơn vị phát hành" onClose={onClose}>
      <form onSubmit={handleSave}>
        <div className="form-grid">
          <label className="field">
            Tên đơn vị
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
          </label>
          <label className="field">
            Người đại diện
            <input value={rep} onChange={(e) => setRep(e.target.value)} required maxLength={100} />
          </label>
          {role === 'admin' ? (
            <label className="field">
              Trạng thái hợp tác
              <select value={active ? 'yes' : 'no'} onChange={(e) => setActive(e.target.value === 'yes')}>
                <option value="yes">Đang hoạt động</option>
                <option value="no">Tạm đình chỉ</option>
              </select>
            </label>
          ) : null}
        </div>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn primary">
            Lưu thay đổi
          </button>
        </div>
      </form>
    </DialogModal>
  );
}

export function PublishersPage({ onOpenDetail }: { onOpenDetail?: (target: DetailTarget) => void }) {
  const { role } = useAuth();
  const { data, saveCompany } = useDemoStore();
  const [editing, setEditing] = useState<Company | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  return (
    <>
      <PageHeader
        title="Nhà phát hành"
        actions={
          role === 'admin' ? (
            <button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>
              <Icon name="plus" />
              Tạo tài khoản
            </button>
          ) : undefined
        }
      />
      <DataTable
        columns={[
          { label: 'Đơn vị', width: 30 },
          { label: 'Người đại diện', width: 22, cls: 'medium' },
          { label: 'Tác phẩm', width: 13, cls: 'optional' },
          { label: 'Trạng thái', width: 18, cls: 'medium' },
          { label: 'Thao tác', width: 17 },
        ]}
        rows={data.companies.map((c) => [
          <button
            key={c.id}
            type="button"
            className="title-link cut"
            onClick={() => onOpenDetail?.({ type: 'publisher', id: c.id })}
          >
            {c.name}
          </button>,
          c.rep,
          data.tracks.filter((item) => item.publisher === c.id).length,
          <StatusTag key="st" code={c.active ? 'active' : 'locked'} />,
          <div key="act" className="row-actions-inline">
            <button type="button" className="btn small" onClick={() => setEditing(c)}>
              Quản lý
            </button>
            <RowMenu
              items={[
                { label: 'Chỉnh thông tin', onClick: () => setEditing(c) },
                {
                  label: c.active ? 'Tạm đình chỉ' : 'Kích hoạt lại',
                  danger: c.active,
                  onClick: () => saveCompany(c.id, { name: c.name, rep: c.rep, active: !c.active }, role),
                },
              ]}
            />
          </div>,
        ])}
      />
      <CompanyModal key={editing?.id || 'none'} company={editing} onClose={() => setEditing(null)} />
      <CreateAccountModal open={createOpen} defaultRole="publisher" onClose={() => setCreateOpen(false)} />
    </>
  );
}

export function CompanyPage({ onOpenDetail }: { onOpenDetail?: (target: DetailTarget) => void }) {
  const { role, activePublisherId, firebaseUser } = useAuth();
  const { data, currentProfile } = useDemoStore();
  const [editing, setEditing] = useState<Company | null>(null);

  const profile = currentProfile(role);
  const c = data.companies.find((x) => x.id === activePublisherId) || data.companies[0];
  const myTracks = data.tracks.filter((t) => t.publisher === activePublisherId);
  const approvedCount = myTracks.filter((t) => t.status === 'approved').length;
  const pendingCount = myTracks.filter((t) => t.status === 'pending').length;
  const totalPlays = myTracks.reduce((sum, t) => sum + (Number(t.plays) || 0), 0);
  const roster = data.artists
    .filter((a) => myTracks.some((t) => t.artist === a.id))
    .map((a) => {
      const aTracks = myTracks.filter((t) => t.artist === a.id);
      return {
        artist: a,
        trackCount: aTracks.length,
        plays: aTracks.reduce((s, t) => s + (Number(t.plays) || 0), 0),
      };
    })
    .sort((a, b) => b.trackCount - a.trackCount || b.plays - a.plays);

  if (!c) {
    return (
      <>
        <PageHeader title="Thông tin đơn vị" />
        <EmptyState />
      </>
    );
  }

  const repAvatar = firebaseUser?.photoURL || profile.avatarUrl;
  const repName =
    c.rep && c.rep.trim() && c.rep !== 'Chưa cập nhật'
      ? c.rep
      : profile.name || firebaseUser?.displayName || 'Người đại diện';
  const repEmail = profile.email || firebaseUser?.email || '';
  const unitLogo = c.logoUrl || repAvatar || undefined;

  return (
    <>
      <PageHeader
        title="Thông tin đơn vị"
        actions={
          <button type="button" className="btn primary" onClick={() => setEditing(c)}>
            <Icon name="edit" />
            Chỉnh sửa
          </button>
        }
      />

      {/* Profile Hero Card */}
      <section className="pub-hero-card">
        <div className="pub-hero-main">
          <div className="pub-hero-avatar">
            <InitialAvatar name={c.name} src={unitLogo} size={96} />
          </div>
          <div className="pub-hero-copy">
            <div className="pub-hero-badges">
              <StatusTag code={c.active ? 'active' : 'locked'} />
              {c.verified ? (
                <TierPill tone="lime">
                  <Icon name="check" /> Đã xác minh
                </TierPill>
              ) : null}
            </div>
            <h2>{c.name}</h2>
            <div className="pub-rep-row">
              <InitialAvatar name={repName} src={repAvatar} size={32} />
              <div className="pub-rep-meta">
                <b>{repName}</b>
                {repEmail ? <small className="sub">{repEmail}</small> : <small className="sub">Người đại diện đơn vị</small>}
              </div>
            </div>
          </div>
        </div>

        <div className="pub-hero-kpis">
          <div className="pub-kpi-box">
            <small>Bản phát hành</small>
            <strong>{num(myTracks.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Đã duyệt</small>
            <strong>{num(approvedCount)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Chờ duyệt</small>
            <strong>{num(pendingCount)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Nghệ sĩ</small>
            <strong>{num(roster.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Tổng lượt nghe</small>
            <strong>{num(totalPlays)}</strong>
          </div>
        </div>
      </section>

      <SectionBlock title="Nghệ sĩ thuộc danh mục" count={roster.length}>
        {roster.length ? (
          <div className="pub-roster-grid">
            {roster.map(({ artist, trackCount, plays }) => (
              <button
                key={artist.id}
                type="button"
                className="pub-artist-card"
                onClick={() => onOpenDetail?.({ type: 'artist', id: artist.id })}
              >
                <div className="pub-artist-avatar">
                  <InitialAvatar name={artist.name} src={artist.cover} size={96} />
                </div>
                <div className="pub-artist-name-row">
                  <h3 className="cut">{artist.name}</h3>
                  {artist.verified ? (
                    <span className="pub-verified-dot" title="Nghệ sĩ đã xác minh">
                      <Icon name="check" />
                    </span>
                  ) : null}
                </div>
                <small className="sub">
                  {trackCount} tác phẩm{plays > 0 ? ` · ${num(plays)} lượt` : ''}
                </small>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState message="Chưa có nghệ sĩ nào thuộc danh mục." />
        )}
      </SectionBlock>
      <CompanyModal key={editing?.id || 'none'} company={editing} onClose={() => setEditing(null)} />
    </>
  );
}
