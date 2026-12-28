import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { DataTable, FilterTabs } from '@/components/DataTable';
import { DialogModal, InfoList } from '@/components/DialogModal';
import { RowMenu } from '@/components/RowMenu';
import { PageHeader, StatusTag } from '@/components/StatusTag';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { STATE_LABELS } from '@/lib/format';
import type { ReportRecord } from '@/lib/types';

export function ReportsPage({ onInspectTrack }: { onInspectTrack?: (trackId: string) => void }) {
  const { role, filter, setFilter } = useAuth();
  const { data, resolveReport } = useDemoStore();
  const { currentSongId, stopPlayer } = useAudio();

  const [selected, setSelected] = useState<ReportRecord | null>(null);
  const [result, setResult] = useState<'dismissed' | 'resolved'>('dismissed');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  const rows = data.reports.filter((r) => filter === 'all' || (filter === 'open') === (r.status === 'open'));

  const openReport = (r: ReportRecord) => {
    setSelected(r);
    setResult('dismissed');
    setNote('');
    setError('');
  };

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const trimmed = note.trim();
    if (!trimmed) {
      setError('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    resolveReport(selected.id, result, trimmed, role);
    if (result === 'resolved' && selected.target && currentSongId === selected.target) {
      stopPlayer();
    }
    setSelected(null);
  };

  return (
    <>
      <PageHeader title="Báo cáo vi phạm" />
      <div className="toolbar">
        <FilterTabs
          items={[
            ['all', 'Tất cả'],
            ['open', 'Chờ xử lý'],
            ['closed', 'Đã xử lý'],
          ]}
          value={filter}
          onChange={setFilter}
        />
      </div>
      <DataTable
        columns={[
          { label: 'Nội dung', width: 40 },
          { label: 'Loại', width: 17, cls: 'medium' },
          { label: 'Trạng thái', width: 20, cls: 'medium' },
          { label: 'Thao tác', width: 23 },
        ]}
        rows={rows.map((r) => [
          <span key={r.id}>
            <b>{r.name}</b>
            {role === 'admin' ? <small className="sub">{r.id}</small> : null}
          </span>,
          r.kind,
          <StatusTag key="st" code={r.status} />,
          <div key="act" className="row-actions-inline">
            <button type="button" className="btn small" onClick={() => openReport(r)}>
              {r.status === 'open' ? 'Xử lý' : 'Chi tiết'}
            </button>
            <RowMenu
              items={[
                { label: r.status === 'open' ? 'Xử lý báo cáo' : 'Xem chi tiết', onClick: () => openReport(r) },
                ...(r.target && onInspectTrack
                  ? [{ label: 'Xem nội dung liên quan', onClick: () => onInspectTrack(r.target!) }]
                  : []),
              ]}
            />
          </div>,
        ])}
      />

      <DialogModal
        open={!!selected}
        title={
          selected
            ? role === 'admin'
              ? selected.status === 'open'
                ? `Báo cáo ${selected.id}`
                : selected.id
              : selected.name
            : ''
        }
        onClose={() => setSelected(null)}
      >
        {selected ? (
          selected.status !== 'open' ? (
            <InfoList
              rows={[
                ['Nội dung', selected.name],
                ['Loại', selected.kind],
                ['Lý do báo cáo', selected.reason],
                ['Kết quả', STATE_LABELS[selected.status] || selected.status],
                ['Ghi chú', selected.note || ''],
              ]}
            />
          ) : (
            <form onSubmit={handleConfirm}>
              <div className="form-grid">
                <InfoList
                  rows={[
                    ['Nội dung', selected.name],
                    ['Loại', selected.kind],
                    ['Lý do báo cáo', selected.reason],
                  ]}
                />
                <label className="field">
                  Quyết định
                  <select value={result} onChange={(e) => setResult(e.target.value as 'dismissed' | 'resolved')}>
                    <option value="dismissed">Bỏ qua báo cáo</option>
                    <option value="resolved">Gỡ nội dung vi phạm</option>
                  </select>
                </label>
                <label className="field">
                  Ghi chú xử lý
                  <textarea maxLength={400} required value={note} onChange={(e) => setNote(e.target.value)} />
                </label>
              </div>
              {error ? <p className="error" role="alert">{error}</p> : null}
              <div className="modal-actions">
                <button type="button" className="btn" onClick={() => setSelected(null)}>
                  Hủy
                </button>
                <button type="submit" className="btn primary">
                  Xác nhận
                </button>
              </div>
            </form>
          )
        ) : null}
      </DialogModal>
    </>
  );
}
