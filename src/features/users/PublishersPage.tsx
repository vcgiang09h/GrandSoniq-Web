import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { DataTable } from '@/components/DataTable';
import { DialogModal, InfoList } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { EmptyState, PageHeader, SectionBlock, StatusTag } from '@/components/StatusTag';
import { useDemoStore } from '@/lib/useDemoStore';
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

export function PublishersPage() {
  const { role } = useAuth();
  const { data, saveCompany } = useDemoStore();
  const [editing, setEditing] = useState<Company | null>(null);

  return (
    <>
      <PageHeader title="Nhà phát hành" />
      <DataTable
        columns={[
          { label: 'Đơn vị', width: 30 },
          { label: 'Người đại diện', width: 22, cls: 'medium' },
          { label: 'Tác phẩm', width: 13, cls: 'optional' },
          { label: 'Trạng thái', width: 18, cls: 'medium' },
          { label: 'Thao tác', width: 17 },
        ]}
        rows={data.companies.map((c) => [
          <strong key={c.id}>{c.name}</strong>,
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
    </>
  );
}

export function CompanyPage() {
  const { activePublisherId } = useAuth();
  const { data } = useDemoStore();
  const [editing, setEditing] = useState<Company | null>(null);
  const c = data.companies.find((x) => x.id === activePublisherId) || data.companies[0];
  const myTracks = data.tracks.filter((t) => t.publisher === activePublisherId);
  const roster = data.artists.filter((a) => myTracks.some((t) => t.artist === a.id));

  if (!c) {
    return (
      <>
        <PageHeader title="Thông tin đơn vị" />
        <EmptyState />
      </>
    );
  }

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
      <section className="quick-peek">
        <h3>{c.name}</h3>
        <InfoList
          rows={[
            ['Đại diện', c.rep],
            ['Trạng thái', c.active ? 'Đang hoạt động' : 'Tạm đình chỉ'],
            ['Bản phát hành', myTracks.length],
          ]}
        />
      </section>
      <SectionBlock title="Nghệ sĩ thuộc danh mục">
        <div className="card-grid">
          {roster.map((a) => (
            <div key={a.id} className="card">
              <Artwork item={a} />
              <h3>{a.name}</h3>
            </div>
          ))}
        </div>
      </SectionBlock>
      <CompanyModal key={editing?.id || 'none'} company={editing} onClose={() => setEditing(null)} />
    </>
  );
}
