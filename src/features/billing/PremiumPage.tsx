import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary, DEFAULT_PLANS } from '@/auth/permissions';
import { DataTable } from '@/components/DataTable';
import { DialogModal, InfoList } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { PageHeader, SectionBlock, StatusTag, TierPill } from '@/components/StatusTag';
import { formatDate, num } from '@/lib/format';
import { useDemoStore } from '@/lib/useDemoStore';
import type { OrderRecord, SubscriptionRecord } from '@/lib/types';

interface PlanCycle {
  id: 'monthly' | 'quarterly' | 'yearly';
  label: string;
  months: number;
  price: number;
  badge?: string;
}

const CYCLES: PlanCycle[] = [
  { id: 'monthly', label: '1 tháng', months: 1, price: 49_000 },
  { id: 'quarterly', label: '3 tháng', months: 3, price: 129_000, badge: 'Tiết kiệm 12%' },
  { id: 'yearly', label: '12 tháng', months: 12, price: 469_000, badge: 'Tiết kiệm 20%' },
];

export function PremiumPage() {
  const { role, openAccessModal, navigate } = useAuth();
  const { data, firestoreRepo, activeUid, currentProfile, showToast } = useDemoStore();
  const s = accessSummary(role);
  const profile = currentProfile(role);

  const [cycleId, setCycleId] = useState<PlanCycle['id']>('monthly');
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<'vnpay' | 'qr' | 'card'>('vnpay');
  const [busy, setBusy] = useState(false);
  const [userOrders, setUserOrders] = useState<OrderRecord[]>([]);
  const [userSubs, setUserSubs] = useState<SubscriptionRecord[]>([]);

  useEffect(() => {
    if (!firestoreRepo || !activeUid) return;
    const unsubOrders = firestoreRepo.subscribeUserOrders(activeUid, setUserOrders);
    const unsubSubs = firestoreRepo.subscribeUserSubscriptions(activeUid, setUserSubs);
    return () => {
      unsubOrders();
      unsubSubs();
    };
  }, [activeUid, firestoreRepo]);

  const cycle = CYCLES.find((c) => c.id === cycleId) || CYCLES[0];
  const freePlan = data.plans[1] ?? DEFAULT_PLANS[1];
  const premPlan = data.plans[2] ?? DEFAULT_PLANS[2];
  const visibleOrders = firestoreRepo && activeUid ? userOrders : data.orders.slice(0, 3);
  const visibleSubs = firestoreRepo && activeUid ? userSubs : data.subscriptions.slice(0, 2);

  const handleCheckout = () => {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setCheckoutOpen(false);
      if (firestoreRepo) {
        showToast(
          'Theo firestore.rules, payment_orders & subscriptions chỉ do Backend VNPay IPN ghi. Hãy kết nối API tạo URL thanh toán VNPay để hoàn tất giao dịch thật.'
        );
        return;
      }
      showToast(`Mô phỏng VNPay thành công (${cycle.label} · ${num(cycle.price)} ₫). Đang chuyển sang tài khoản Premium!`);
      navigate('home', 'premium');
    }, 550);
  };

  return (
    <>
      <PageHeader
        title="Gói Premium GrandSoniq"
        sub="Âm thanh Lossless FLAC, không quảng cáo & phòng nghe chung Live Jam"
        actions={
          s.effectiveTier === 'premium' ? (
            <TierPill tone="lime">Đang kích hoạt Premium</TierPill>
          ) : s.isExpired ? (
            <TierPill tone="bad">Premium đã hết hạn</TierPill>
          ) : (
            <TierPill>Gói Free hiện tại</TierPill>
          )
        }
      />

      {s.isExpired ? (
        <div className="dna-upgrade-banner">
          <div>
            <strong>Gói Premium của bạn đã hết hạn</strong>
            <small className="sub">Gia hạn ngay để mở lại Lossless, tải nhạc ngoại tuyến và tạo phòng Live Jam.</small>
          </div>
          <button type="button" className="btn primary small" onClick={() => setCheckoutOpen(true)}>
            Gia hạn ngay
          </button>
        </div>
      ) : null}

      <section className="billing-cycles">
        {CYCLES.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`billing-cycle-card ${cycleId === c.id ? 'active' : ''}`}
            onClick={() => setCycleId(c.id)}
          >
            <div className="line">
              <b>Gói {c.label}</b>
              {c.badge ? <TierPill tone="lime">{c.badge}</TierPill> : null}
            </div>
            <div className="billing-price">{num(c.price)} ₫</div>
            <small className="sub">≈ {num(Math.round(c.price / c.months))} ₫ / tháng</small>
          </button>
        ))}
      </section>

      <div className="billing-cta-bar">
        <div>
          <strong>Lựa chọn: Premium {cycle.label}</strong>
          <small className="sub">Thanh toán an toàn qua cổng VNPay (Sandbox / Demo trên Web).</small>
        </div>
        {s.roleKey === 'guest' ? (
          <button type="button" className="btn primary" onClick={() => openAccessModal()}>
            Đăng nhập để nâng cấp
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={() => setCheckoutOpen(true)}>
            <Icon name="crown" />
            {s.effectiveTier === 'premium' ? 'Gia hạn thêm' : `Nâng cấp · ${num(cycle.price)} ₫`}
          </button>
        )}
      </div>

      <SectionBlock title="So sánh quyền lợi Free & Premium">
        <div className="billing-compare-grid">
          <article className="billing-plan-card">
            <h3>Free</h3>
            <div className="billing-price">0 ₫</div>
            <ul className="billing-features">
              <li><Icon name="check" />Chất lượng phát {freePlan.quality}</li>
              <li><Icon name="check" />Bỏ qua {freePlan.skip ?? 6} lượt / ngày</li>
              <li><Icon name="check" />AI Playlist: {freePlan.ai} lượt / ngày</li>
              <li><Icon name="check" />Tham gia phòng Live Jam</li>
              <li className="off"><Icon name="close" />Không có quảng cáo</li>
              <li className="off"><Icon name="close" />Tạo phòng Live Jam</li>
            </ul>
          </article>

          <article className="billing-plan-card featured">
            <div className="line">
              <h3>Premium</h3>
              <TierPill tone="lime">KHUYÊN DÙNG</TierPill>
            </div>
            <div className="billing-price">{num(cycle.price)} ₫ / {cycle.label}</div>
            <ul className="billing-features">
              <li><Icon name="check" />Chất lượng tối đa {premPlan.quality}</li>
              <li><Icon name="check" />Bỏ qua bài hát không giới hạn</li>
              <li><Icon name="check" />AI Playlist: {premPlan.ai} lượt / ngày</li>
              <li><Icon name="check" />Tạo &amp; điều phối phòng Live Jam</li>
              <li><Icon name="check" />Không quảng cáo &amp; nghe ngoại tuyến</li>
            </ul>
          </article>
        </div>
      </SectionBlock>

      {visibleSubs.length || visibleOrders.length ? (
        <SectionBlock title={`Lịch sử gói thuê bao & giao dịch${firestoreRepo && activeUid ? ' (Firestore)' : ''}`}>
          {visibleSubs.length ? (
            <div style={{ marginBottom: 16 }}>
              <DataTable
                columns={[
                  { label: 'Mã gói', width: 32 },
                  { label: 'Hết hạn', width: 24, cls: 'medium' },
                  { label: 'Số tiền', width: 20, cls: 'optional' },
                  { label: 'Trạng thái', width: 24 },
                ]}
                rows={visibleSubs.map((sub) => [
                  <b key={sub.id}>{sub.id}</b>,
                  sub.endDate ? formatDate(sub.endDate) : '—',
                  `${num(sub.amount)} ₫`,
                  <StatusTag key="st" code={sub.status === 'active' ? 'active' : 'expired'} />,
                ])}
              />
            </div>
          ) : null}
          {visibleOrders.length ? (
            <DataTable
              columns={[
                { label: 'Mã giao dịch', width: 32 },
                { label: 'Ngày tạo', width: 24, cls: 'medium' },
                { label: 'Số tiền', width: 20, cls: 'optional' },
                { label: 'Trạng thái', width: 24 },
              ]}
              rows={visibleOrders.map((o) => [
                <b key={o.id}>{o.id}</b>,
                o.created ? formatDate(o.created) : '—',
                `${num(o.amount)} ₫`,
                <StatusTag
                  key="st"
                  code={
                    o.status === 'paid' || o.status === 'Thành công'
                      ? 'active'
                      : o.status === 'failed'
                        ? 'rejected'
                        : 'pending'
                  }
                />,
              ])}
            />
          ) : null}
        </SectionBlock>
      ) : null}

      <DialogModal open={checkoutOpen} title="Thanh toán VNPay (Mô phỏng)" onClose={() => setCheckoutOpen(false)} busy={busy}>
        <div className="form-grid">
          <InfoList
            rows={[
              ['Tài khoản', `${profile.name} (${profile.email || 'Demo'})`],
              ['Chu kỳ gói', `GrandSoniq Premium · ${cycle.label}`],
              ['Tổng thanh toán', `${num(cycle.price)} ₫`],
            ]}
          />
          <div className="field">
            Phương thức thanh toán
            <div className="ai-chips">
              <button type="button" className={`ai-chip ${payMethod === 'vnpay' ? 'active' : ''}`} onClick={() => setPayMethod('vnpay')}>
                Ví VNPay
              </button>
              <button type="button" className={`ai-chip ${payMethod === 'qr' ? 'active' : ''}`} onClick={() => setPayMethod('qr')}>
                VNPay QR
              </button>
              <button type="button" className={`ai-chip ${payMethod === 'card' ? 'active' : ''}`} onClick={() => setPayMethod('card')}>
                Thẻ ATM / Visa
              </button>
            </div>
          </div>
          <p className="sub">
            Bản demo mô phỏng luồng IPN của `VnPayCheckoutScreen.kt` trên Android — không trừ tiền thật.
          </p>
          <div className="modal-actions">
            <button type="button" className="btn" disabled={busy} onClick={() => setCheckoutOpen(false)}>
              Hủy
            </button>
            <button type="button" className="btn primary" disabled={busy} onClick={handleCheckout}>
              {busy ? 'Đang xử lý VNPay...' : `Thanh toán ${num(cycle.price)} ₫`}
            </button>
          </div>
        </div>
      </DialogModal>
    </>
  );
}
