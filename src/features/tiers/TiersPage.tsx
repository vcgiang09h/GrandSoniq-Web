import { useState } from 'react';
import { DEFAULT_GUEST_PREVIEW_SECONDS, DEFAULT_PLANS } from '@/auth/permissions';
import { useAuth } from '@/auth/useAuth';
import { DataTable } from '@/components/DataTable';
import { DialogModal } from '@/components/DialogModal';
import { PageHeader } from '@/components/StatusTag';
import { useDemoStore } from '@/lib/useDemoStore';
import type { TierPlan } from '@/lib/types';

export function TiersPage() {
  const { role } = useAuth();
  const { data, updatePlanTier } = useDemoStore();
  const plans = data.plans.length >= 3 ? data.plans : DEFAULT_PLANS;
  const [editIdx, setEditIdx] = useState<number | null>(null);
  const [preview, setPreview] = useState(DEFAULT_GUEST_PREVIEW_SECONDS);
  const [skip, setSkip] = useState(6);
  const [ai, setAi] = useState(0);
  const [quality, setQuality] = useState('Tiêu chuẩn');

  const openTier = (idx: number) => {
    const p = plans[idx];
    setEditIdx(idx);
    setPreview(Math.max(DEFAULT_GUEST_PREVIEW_SECONDS, p.preview ?? DEFAULT_GUEST_PREVIEW_SECONDS));
    setSkip(p.skip ?? 0);
    setAi(p.ai ?? 0);
    setQuality(p.quality);
  };

  const editing = editIdx !== null ? plans[editIdx] : undefined;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editIdx === null || !editing) return;
    const safePreview = Math.max(
      DEFAULT_GUEST_PREVIEW_SECONDS,
      Math.round(Number(preview) || DEFAULT_GUEST_PREVIEW_SECONDS)
    );
    const next: TierPlan = {
      ...editing,
      ...(editing.name === 'Khách' ? { preview: safePreview } : {}),
      ...(editing.name === 'Free' ? { skip: Math.max(0, Math.round(Number(skip) || 0)) } : {}),
      ai: Math.max(0, Math.round(Number(ai) || 0)),
      quality,
    };
    const changes: string[] = [];
    if (editing.name === 'Khách' && editing.preview !== next.preview) changes.push(`Nghe thử ${editing.preview}s → ${next.preview}s`);
    if (editing.name === 'Free' && editing.skip !== next.skip) changes.push(`Bỏ qua ${editing.skip} → ${next.skip}`);
    if (editing.ai !== next.ai) changes.push(`Playlist AI ${editing.ai} → ${next.ai}`);
    if (editing.quality !== next.quality) changes.push(`Âm thanh ${editing.quality} → ${next.quality}`);

    updatePlanTier(editIdx, next, changes.length ? changes.join(', ') : undefined, role);
    setEditIdx(null);
  };

  return (
    <>
      <PageHeader title="Gói & hạn mức" />
      <DataTable
        columns={[
          { label: 'Gói nghe', width: 26 },
          { label: 'Nghe thử', width: 15, cls: 'optional' },
          { label: 'Bỏ qua / ngày', width: 19, cls: 'medium' },
          { label: 'Playlist AI / ngày', width: 19, cls: 'medium' },
          { label: 'Thao tác', width: 21 },
        ]}
        rows={plans.map((p, i) => [
          <span key={p.name}>
            <b>{p.name}</b>
            <span className="sub">{p.quality ?? 'Nghe thử'}</span>
          </span>,
          i === 0 ? `${p.preview ?? DEFAULT_GUEST_PREVIEW_SECONDS} giây` : 'Toàn bài',
          i === 2 ? 'Không giới hạn' : p.skip ?? '—',
          p.ai ?? '—',
          <button key="act" type="button" className="btn small" onClick={() => openTier(i)}>
            Chỉnh sửa
          </button>,
        ])}
      />

      <DialogModal open={!!editing} title={editing ? `Gói ${editing.name}` : ''} onClose={() => setEditIdx(null)}>
        {editing ? (
          <form onSubmit={handleSave}>
            <div className="form-grid">
              {editing.name === 'Khách' ? (
                <label className="field">
                  Thời lượng nghe thử cho khách chưa đăng nhập (giây)
                  <input
                    type="number"
                    min={DEFAULT_GUEST_PREVIEW_SECONDS}
                    max={3600}
                    step={1}
                    required
                    value={preview}
                    onChange={(e) => setPreview(Number(e.target.value))}
                  />
                  <small>Mặc định tối thiểu {DEFAULT_GUEST_PREVIEW_SECONDS} giây; có thể chỉnh lâu hơn (đồng bộ DB).</small>
                </label>
              ) : editing.name === 'Free' ? (
                <label className="field">
                  Lượt bỏ qua mỗi ngày
                  <input type="number" min={0} max={100000} step={1} required value={skip} onChange={(e) => setSkip(Number(e.target.value))} />
                </label>
              ) : (
                <p>Bỏ qua không giới hạn</p>
              )}
              <label className="field">
                Lượt tạo playlist AI mỗi ngày
                <input type="number" min={0} max={100000} step={1} required value={ai} onChange={(e) => setAi(Number(e.target.value))} />
              </label>
              <label className="field">
                Chất lượng tối đa
                <select value={quality} onChange={(e) => setQuality(e.target.value)}>
                  <option value="Tiêu chuẩn">Tiêu chuẩn</option>
                  <option value="Cao (320 kbps)">Cao (320 kbps)</option>
                  <option value="Lossless">Lossless</option>
                </select>
              </label>
            </div>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setEditIdx(null)}>
                Hủy
              </button>
              <button type="submit" className="btn primary">
                Lưu hạn mức
              </button>
            </div>
          </form>
        ) : null}
      </DialogModal>
    </>
  );
}
