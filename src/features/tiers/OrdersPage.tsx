import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { DataTable, FilterTabs } from '@/components/DataTable';
import { DialogModal, InfoList } from '@/components/DialogModal';
import { PageHeader, SectionBlock, StatusTag } from '@/components/StatusTag';
import { getFirebaseServices, isFirestoreStoreEnabled } from '@/lib/firebase';
import { COLLECTIONS } from '@/lib/repositories/converters';
import { useDemoStore } from '@/lib/useDemoStore';
import { formatDate, num } from '@/lib/format';
import type { OrderRecord, SubscriptionRecord } from '@/lib/types';

type TimeRange = 'all' | 'today' | '7d' | '30d' | 'month' | 'year';

function matchTimeRange(ts: number, range: TimeRange): boolean {
  if (range === 'all' || !ts) return true;
  const now = new Date();
  const d = new Date(ts);
  if (range === 'today') {
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
  }
  if (range === '7d') return Date.now() - ts <= 7 * 86_400_000;
  if (range === '30d') return Date.now() - ts <= 30 * 86_400_000;
  if (range === 'month') return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  if (range === 'year') return d.getFullYear() === now.getFullYear();
  return true;
}

export function OrdersPage() {
  const { role } = useAuth();
  const { data, showToast } = useDemoStore();
  const [selected, setSelected] = useState<OrderRecord | null>(null);
  const [range, setRange] = useState<TimeRange>('all');
  const [cancelSub, setCancelSub] = useState<SubscriptionRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelErr, setCancelErr] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);

  const userName = (id: string) => data.users.find((u) => u.id === id)?.name || id;

  const filtered = useMemo(
    () => data.orders.filter((o) => matchTimeRange(o.created, range)),
    [data.orders, range]
  );

  const totalRevenue = useMemo(
    () => filtered.reduce((sum, o) => sum + (Number.isFinite(o.amount) ? o.amount : 0), 0),
    [filtered]
  );

  const handleCancelSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelSub || cancelBusy) return;
    const trimmed = cancelReason.trim();
    if (!trimmed) {
      setCancelErr('Bắt buộc nhập lý do hủy gói (cancellation_reason).');
      return;
    }
    setCancelErr('');
    setCancelBusy(true);
    try {
      if (isFirestoreStoreEnabled) {
        const services = getFirebaseServices();
        if (!services) throw new Error('Firebase chưa sẵn sàng.');
        // Tuân thủ firestore.rules: hủy gói bắt buộc có cancellation_reason + cancelled_at (snake_case)
        await updateDoc(doc(services.db, COLLECTIONS.subscriptions, cancelSub.id), {
          status: 'cancelled',
          cancellation_reason: trimmed,
          cancelled_at: serverTimestamp(),
        });
      }
      showToast('Đã hủy gói thuê bao thành công.');
      setCancelSub(null);
      setCancelReason('');
    } catch (err) {
      setCancelErr(err instanceof Error ? err.message : 'Không thể hủy gói thuê bao.');
    } finally {
      setCancelBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Giao dịch & thuê bao" />
      <div className="toolbar">
        <FilterTabs
          items={[
            ['all', 'Tất cả'],
            ['today', 'Hôm nay'],
            ['7d', '7 ngày'],
            ['30d', '30 ngày'],
            ['month', 'Tháng này'],
            ['year', 'Năm nay'],
          ]}
          value={range}
          onChange={(v) => setRange(v as TimeRange)}
        />
        <span className="sub">
          {filtered.length} giao dịch · Tổng: <b>{num(totalRevenue)} ₫</b>
        </span>
      </div>
      <DataTable
        columns={[
          { label: 'Tài khoản', width: 27 },
          { label: 'Mã giao dịch', width: 15, cls: 'medium' },
          { label: 'Ngày', width: 17, cls: 'optional' },
          { label: 'Số tiền', width: 16, cls: 'medium' },
          { label: 'Trạng thái', width: 25 },
        ]}
        rows={filtered.map((o) => [
          <span key={o.id}>
            <button type="button" className="title-link" onClick={() => setSelected(o)}>
              {userName(o.user)}
            </button>
            <small className="sub">Premium</small>
          </span>,
          o.id,
          formatDate(o.created),
          `${num(o.amount)} ₫`,
          <button key="st" type="button" onClick={() => setSelected(o)}>
            <StatusTag code={o.status === 'paid' || o.status === 'Thành công' ? 'active' : o.status === 'failed' ? 'rejected' : 'pending'} />
          </button>,
        ])}
      />

      {data.subscriptions.length ? (
        <SectionBlock title="Gói thuê bao">
          <DataTable
            columns={[
              { label: 'Tài khoản', width: 28 },
              { label: 'Hết hạn', width: 20, cls: 'medium' },
              { label: 'Số tiền', width: 16, cls: 'optional' },
              { label: 'Trạng thái', width: 18 },
              { label: 'Thao tác', width: 18 },
            ]}
            rows={data.subscriptions.map((sub) => [
              <strong key={sub.id}>{userName(sub.user)}</strong>,
              sub.endDate ? formatDate(sub.endDate) : '—',
              `${num(sub.amount)} ₫`,
              <StatusTag key="st" code={sub.status === 'active' ? 'active' : 'expired'} />,
              role === 'admin' && sub.status === 'active' ? (
                <button
                  key="act"
                  type="button"
                  className="btn small danger"
                  onClick={() => {
                    setCancelSub(sub);
                    setCancelReason('');
                    setCancelErr('');
                  }}
                >
                  Hủy gói
                </button>
              ) : (
                '—'
              ),
            ])}
          />
        </SectionBlock>
      ) : null}

      <DialogModal open={!!selected} title={selected ? `Giao dịch ${selected.id}` : ''} onClose={() => setSelected(null)}>
        {selected ? (
          <InfoList
            rows={[
              ['Tài khoản', userName(selected.user)],
              ['Gói', 'Premium'],
              ['Số tiền', `${num(selected.amount)} ₫`],
              ['Thời gian', formatDate(selected.created)],
              ['Trạng thái', selected.status],
            ]}
          />
        ) : null}
      </DialogModal>

      <DialogModal open={!!cancelSub} title="Hủy gói thuê bao" onClose={() => setCancelSub(null)} busy={cancelBusy}>
        <form onSubmit={(e) => void handleCancelSubscription(e)}>
          <div className="form-grid">
            <label className="field">
              Lý do hủy gói (bắt buộc)
              <textarea
                required
                maxLength={400}
                placeholder="Nhập lý do hủy gói thuê bao..."
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
              />
            </label>
          </div>
          {cancelErr ? <p className="error" role="alert">{cancelErr}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" disabled={cancelBusy} onClick={() => setCancelSub(null)}>
              Đóng
            </button>
            <button type="submit" className="btn danger" disabled={cancelBusy}>
              {cancelBusy ? 'Đang xử lý...' : 'Xác nhận hủy gói'}
            </button>
          </div>
        </form>
      </DialogModal>
    </>
  );
}
