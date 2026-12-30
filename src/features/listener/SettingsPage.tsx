import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary, isListenerRole, ROLES } from '@/auth/permissions';
import { InitialAvatar } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { PageHeader, StatusTag, TierPill } from '@/components/StatusTag';
import { getFirebaseServices, isFirestoreStoreEnabled } from '@/lib/firebase';
import { formatDate } from '@/lib/format';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import {
  revokeDeviceSession,
  revokeOtherDeviceSessions,
  subscribeUserDevices,
  type DeviceSessionRecord,
} from '@/services/deviceSession';
import type { UserSettings } from '@/lib/types';

export function SettingsPage({ onOpenFeedback }: { onOpenFeedback: () => void }) {
  const { role, openAccessModal, firebaseUser, signOutUser } = useAuth();
  const { data, currentProfile, updateSettings, updateAccountProfile, exportPersonalData, changePassword, showToast } = useDemoStore();
  const { vinylMode, toggleVinylMode } = useAudio();

  const [devices, setDevices] = useState<DeviceSessionRecord[]>([]);
  useEffect(() => {
    if (!isFirestoreStoreEnabled || !firebaseUser?.uid) return;
    const services = getFirebaseServices();
    if (!services) return;
    return subscribeUserDevices(
      services.db,
      firebaseUser.uid,
      setDevices,
      () => {
        showToast('Phiên đăng nhập này đã bị đăng xuất từ thiết bị khác.');
        void signOutUser();
      }
    );
  }, [firebaseUser?.uid, showToast, signOutUser]);

  const activeDevices = devices.filter((d) => d.sessionStatus === 'active');
  const thisDevice = activeDevices.find((d) => d.isCurrent);
  const otherDevices = activeDevices.filter((d) => !d.isCurrent);

  const s = accessSummary(role);
  const st = data.userSettings;
  const p = currentProfile(role);
  const isStaff = s.isRestrictedSocial;
  const hidePersonalDemographics = role === 'admin' || role === 'editor' || role === 'publisher';
  const canHigh = s.effectiveTier === 'premium';

  const [profileOpen, setProfileOpen] = useState(false);
  const [pName, setPName] = useState(p.name);
  const [pEmail, setPEmail] = useState(p.email);
  const [pGender, setPGender] = useState(p.gender);
  const [pBirth, setPBirth] = useState(p.birthDate);
  const [pErr, setPErr] = useState('');

  const [pwOpen, setPwOpen] = useState(false);
  const [oldPw, setOldPw] = useState('');
  const [nextPw, setNextPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [revokePromptOpen, setRevokePromptOpen] = useState(false);

  const toggle = (key: keyof UserSettings, title: string, sub: string, disabled = false) => (
    <div className="settings-row">
      <div className="s-meta">
        <b>{title}</b>
        <small>{sub}</small>
      </div>
      <label className="gs-toggle">
        <input
          type="checkbox"
          checked={Boolean(st[key])}
          disabled={disabled}
          onChange={(e) => updateSettings({ [key]: e.target.checked } as Partial<UserSettings>, e.target.checked ? 'Đã bật tùy chọn.' : 'Đã tắt tùy chọn.')}
        />
        <span />
      </label>
    </div>
  );

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const tn = pName.trim();
    if (!tn) {
      setPErr('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    updateAccountProfile(
      role,
      hidePersonalDemographics
        ? { name: tn, email: pEmail.trim() }
        : { name: tn, email: pEmail.trim(), gender: pGender, birthDate: pBirth }
    );
    setProfileOpen(false);
    setPErr('');
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwBusy) return;
    if (nextPw !== confirmPw) {
      setPwErr('Mật khẩu xác nhận không khớp.');
      return;
    }
    setPwErr('');
    setPwBusy(true);
    try {
      const currentFbUser = isFirestoreStoreEnabled ? getFirebaseServices()?.auth.currentUser ?? null : null;
      const hasPasswordProvider = Boolean(
        currentFbUser?.providerData?.some((pd) => pd.providerId === 'password')
      );
      if (currentFbUser && currentFbUser.email && hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(currentFbUser.email, oldPw);
        await reauthenticateWithCredential(currentFbUser, cred);
        await updatePassword(currentFbUser, nextPw);
        showToast('Đã cập nhật mật khẩu thành công.');
      } else {
        changePassword(role);
      }
      setPwOpen(false);
      setOldPw('');
      setNextPw('');
      setConfirmPw('');
      // Nếu còn thiết bị khác đang hoạt động (hoặc chưa kiểm tra được ở chế độ Firestore), hỏi người dùng giữ hay đăng xuất
      if (otherDevices.length > 0 || (isFirestoreStoreEnabled && firebaseUser && devices.length === 0)) {
        setRevokePromptOpen(true);
      }
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code: unknown }).code)
          : '';
      if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
        setPwErr('Mật khẩu hiện tại không đúng.');
      } else if (code === 'auth/weak-password') {
        setPwErr('Mật khẩu mới quá yếu (cần ít nhất 6 ký tự).');
      } else if (code === 'auth/requires-recent-login') {
        setPwErr('Vui lòng đăng nhập lại trước khi đổi mật khẩu.');
      } else {
        setPwErr(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
      }
    } finally {
      setPwBusy(false);
    }
  };

  const tierText = s.isLocked
    ? 'Tạm khóa'
    : s.isExpired
      ? 'Premium hết hạn (đang dùng Free)'
      : s.isExempt
        ? ROLES[role].label
        : s.roleKey === 'guest'
          ? 'Khách'
          : s.effectiveTier === 'premium'
            ? 'Gói Premium'
            : 'Gói Free';

  return (
    <>
      <PageHeader
        title="Cài đặt"
        actions={
          s.roleKey !== 'guest' && !s.isLocked ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setPName(p.name);
                setPEmail(p.email);
                setPGender(p.gender);
                setPBirth(p.birthDate);
                setPErr('');
                setProfileOpen(true);
              }}
            >
              <Icon name="edit" />
              Chỉnh thông tin
            </button>
          ) : undefined
        }
      />

      <section className="pub-hero-card" style={{ marginBottom: 22 }}>
        <div className="pub-hero-main">
          <div className="pub-hero-avatar">
            <InitialAvatar
              name={p.name}
              src={firebaseUser?.photoURL || p.avatarUrl}
              size={88}
              fallbackToLogo={isListenerRole(role) || role === 'locked'}
            />
          </div>
          <div className="pub-hero-copy">
            <div className="pub-hero-badges">
              <TierPill tone="lime">{tierText}</TierPill>
              <StatusTag code={s.isLocked ? 'locked' : s.isExpired ? 'expired' : 'active'} />
            </div>
            <h2>{p.name}</h2>
            <small className="sub">{p.email || 'Chưa đăng nhập'}</small>
          </div>
          <button
            type="button"
            className={`btn ${s.roleKey === 'guest' ? 'primary' : ''}`}
            onClick={() => openAccessModal()}
          >
            {s.roleKey === 'guest' ? 'Đăng nhập' : 'Chuyển tài khoản'}
          </button>
        </div>
      </section>

      <section className="settings-group">
        <h3>Tài khoản &amp; Bảo mật</h3>
        {s.roleKey !== 'guest' && !s.isLocked ? (
          <>
            <div className="settings-row">
              <div className="s-meta">
                <b>Đổi mật khẩu</b>
                <small>Cập nhật mật khẩu để bảo vệ tài khoản</small>
              </div>
              <button
                type="button"
                className="btn small"
                onClick={() => {
                  setPwErr('');
                  setPwOpen(true);
                }}
              >
                Đổi mật khẩu
              </button>
            </div>
            <div className="settings-row">
              <div className="s-meta">
                <b>Quản lý dữ liệu cá nhân</b>
                <small>Tải bản sao dữ liệu cá nhân hoặc gửi yêu cầu xóa tài khoản</small>
              </div>
              <button type="button" className="btn small" onClick={() => exportPersonalData(role)}>
                <Icon name="download" />
                Xuất bản sao
              </button>
            </div>
          </>
        ) : null}
        {!s.isLocked && !isStaff ? (
          <div className="settings-row">
            <div className="s-meta">
              <b>Góp ý &amp; báo lỗi</b>
              <small>Gửi đề xuất cải thiện hoặc báo sự cố khi nghe nhạc</small>
            </div>
            <button type="button" className="btn small" onClick={onOpenFeedback}>
              Gửi phản hồi
            </button>
          </div>
        ) : null}
      </section>

      {!isStaff ? (
        <>
          <section className="settings-group">
            <h3>Chất lượng &amp; Tiết kiệm dữ liệu</h3>
            <div className="settings-row">
              <div className="s-meta">
                <b>Chất lượng phát trực tuyến</b>
                <small>
                  {st.dataSaver
                    ? 'Đang giới hạn 128 kbps do bật Tiết kiệm dữ liệu'
                    : canHigh
                      ? 'Chọn chất lượng phát nhạc phù hợp'
                      : 'Gói Free hỗ trợ chuẩn 128 kbps (nâng cấp Premium để mở Cao & Lossless)'}
                </small>
              </div>
              <select
                value={st.streamQuality}
                disabled={s.isLocked || st.dataSaver}
                onChange={(e) => updateSettings({ streamQuality: e.target.value as UserSettings['streamQuality'] })}
              >
                <option value="normal">Chuẩn (128 kbps)</option>
                <option value="high" disabled={!canHigh}>
                  Cao (320 kbps){canHigh ? '' : ' · Premium'}
                </option>
                <option value="lossless" disabled={!canHigh}>
                  Lossless{canHigh ? '' : ' · Premium'}
                </option>
              </select>
            </div>
            <div className="settings-row">
              <div className="s-meta">
                <b>Chất lượng tải về</b>
                <small>{canHigh ? 'Áp dụng cho bài hát tải nghe ngoại tuyến' : 'Yêu cầu gói Premium để tải ngoại tuyến'}</small>
              </div>
              <select
                value={st.downloadQuality}
                disabled={s.isLocked || !canHigh}
                onChange={(e) => updateSettings({ downloadQuality: e.target.value as UserSettings['downloadQuality'] })}
              >
                <option value="normal">Chuẩn (128 kbps)</option>
                <option value="high">Cao (320 kbps)</option>
                <option value="lossless">Lossless</option>
              </select>
            </div>
            {toggle('dataSaver', 'Tiết kiệm dữ liệu', 'Giới hạn phát trực tuyến tối đa 128 kbps', s.isLocked)}
            {toggle('wifiOnly', 'Chỉ tải xuống qua Wi-Fi', 'Tránh tốn dung lượng di động khi tải nhạc', s.isLocked)}
          </section>

          <section className="settings-group">
            <h3>Phát nhạc &amp; Âm thanh</h3>
            {toggle('autoplay', 'Tự động phát tiếp (Autoplay)', 'Tự động thêm và phát bài tương tự khi hết hàng đợi', s.isLocked)}
            {toggle(
              'gapless',
              'Phát liền mạch (Gapless)',
              st.crossfade > 0
                ? `Đang tạm ưu tiên Crossfade ${st.crossfade} giây giữa các bài`
                : 'Loại bỏ khoảng lặng khi chuyển bài kế tiếp',
              s.isLocked
            )}
            {toggle('replayGain', 'Chuẩn hóa âm lượng (ReplayGain)', 'Giữ mức âm lượng cân bằng giữa các bài hát', s.isLocked)}
            <div className="settings-row">
              <div className="s-meta">
                <b>Chế độ Equalizer</b>
                <small>Tùy chỉnh sắc thái âm thanh theo gu nghe</small>
              </div>
              <select value={st.eq} disabled={s.isLocked} onChange={(e) => updateSettings({ eq: e.target.value })}>
                {['Phẳng', 'Bass Boost', 'Vocal', 'Acoustic', 'Pop', 'Rock', 'EDM'].map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="settings-row">
              <div className="s-meta">
                <b>Chuyển bài mượt (Crossfade)</b>
                <small>Hòa trộn âm thanh khi chuyển giữa hai bài hát</small>
              </div>
              <select
                value={st.crossfade}
                disabled={s.isLocked}
                onChange={(e) => updateSettings({ crossfade: Number(e.target.value) })}
              >
                {[0, 2, 4, 6, 8, 12].map((v) => (
                  <option key={v} value={v}>
                    {v === 0 ? 'Tắt' : `${v} giây`}
                  </option>
                ))}
              </select>
            </div>
            <div className="settings-row">
              <div className="s-meta">
                <b>Chế độ đĩa quay</b>
                <small>Hiển thị ảnh bài hát dạng đĩa quay tròn ở trình phát nhạc</small>
              </div>
              <label className="gs-toggle">
                <input type="checkbox" checked={vinylMode} onChange={toggleVinylMode} />
                <span />
              </label>
            </div>
          </section>
        </>
      ) : null}

      <section className="settings-group">
        <h3>Thông báo</h3>
        {toggle('notifSecurity', 'Cảnh báo bảo mật tài khoản', 'Đăng nhập mới, đổi mật khẩu và thay đổi bảo mật', s.isLocked)}
        {!isStaff ? toggle('notifReleases', 'Phát hành bài hát mới', 'Nhận tin khi nghệ sĩ bạn theo dõi ra bài mới', s.isLocked) : null}
        {!isStaff && !s.isExempt ? toggle('notifPremium', 'Cập nhật gói Premium', 'Thông báo gia hạn hoặc sắp hết hạn gói', s.isLocked) : null}
        {toggle('notifSystem', 'Thông báo hệ thống chung', 'Bảo trì và cập nhật tính năng từ GrandSoniq', s.isLocked)}
      </section>

      <section className="settings-group">
        <h3>Ngôn ngữ &amp; Ứng dụng</h3>
        <div className="settings-row">
          <div className="s-meta">
            <b>Ngôn ngữ ứng dụng</b>
            <small>Áp dụng cho toàn bộ giao diện hiển thị</small>
          </div>
          <select value={st.lang} onChange={(e) => updateSettings({ lang: e.target.value as 'vi' | 'en' })}>
            <option value="vi">Tiếng Việt</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="settings-row">
          <div className="s-meta">
            <b>Phiên bản ứng dụng</b>
            <small>GrandSoniq v1.2.0</small>
          </div>
          <TierPill>Đã cập nhật</TierPill>
        </div>
      </section>

      {isFirestoreStoreEnabled && firebaseUser ? (
        <section className="settings-group">
          <div className="settings-row" style={{ paddingBottom: 12 }}>
            <div className="s-meta">
              <h3 style={{ margin: 0, padding: 0, border: 0 }}>Thiết bị đăng nhập</h3>
              <small>Quản lý các thiết bị đang giữ phiên đăng nhập tài khoản này</small>
            </div>
            {otherDevices.length > 0 ? (
              <button
                type="button"
                className="btn small danger"
                onClick={() => {
                  const services = getFirebaseServices();
                  if (!services) return;
                  void revokeOtherDeviceSessions(services.db, devices).then((count) => {
                    showToast(`Đã đăng xuất ${count} thiết bị khác.`);
                  });
                }}
              >
                Đăng xuất tất cả thiết bị khác
              </button>
            ) : null}
          </div>
          {thisDevice ? (
            <div className="settings-row">
              <div className="s-meta">
                <b>{thisDevice.deviceName} · Thiết bị này</b>
                <small>
                  {thisDevice.platform} {thisDevice.appVersion ? `· ${thisDevice.appVersion}` : ''} · Hoạt động:{' '}
                  {thisDevice.lastActiveAt ? formatDate(thisDevice.lastActiveAt) : 'Vừa xong'}
                </small>
              </div>
              <TierPill tone="lime">Đang hoạt động</TierPill>
            </div>
          ) : null}
          {otherDevices.map((dev) => (
            <div key={dev.deviceId} className="settings-row">
              <div className="s-meta">
                <b>{dev.deviceName}</b>
                <small>
                  {dev.platform} {dev.appVersion ? `· ${dev.appVersion}` : ''} · Hoạt động:{' '}
                  {dev.lastActiveAt ? formatDate(dev.lastActiveAt) : '—'}
                </small>
              </div>
              <button
                type="button"
                className="btn small danger"
                onClick={() => {
                  const services = getFirebaseServices();
                  if (!services) return;
                  void revokeDeviceSession(services.db, dev.deviceId).then(() => {
                    showToast(`Đã đăng xuất thiết bị ${dev.deviceName}.`);
                  });
                }}
              >
                Đăng xuất
              </button>
            </div>
          ))}
          {!thisDevice && !otherDevices.length ? (
            <div className="settings-row">
              <small className="sub">Chưa ghi nhận phiên thiết bị nào.</small>
            </div>
          ) : null}
        </section>
      ) : null}

      <DialogModal open={profileOpen} title="Thông tin cá nhân" onClose={() => setProfileOpen(false)}>
        <form onSubmit={handleSaveProfile}>
          <div className="form-grid">
            <label className="field">
              Tên hiển thị
              <input value={pName} onChange={(e) => setPName(e.target.value)} required maxLength={100} />
            </label>
            <label className="field">
              Email
              <input value={pEmail} onChange={(e) => setPEmail(e.target.value)} maxLength={100} />
            </label>
            {!hidePersonalDemographics ? (
              <>
                <label className="field">
                  Giới tính
                  <select value={pGender} onChange={(e) => setPGender(e.target.value)}>
                    {['Chưa cập nhật', 'Nam', 'Nữ', 'Khác'].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Ngày sinh
                  <input type="date" value={pBirth} onChange={(e) => setPBirth(e.target.value)} />
                </label>
              </>
            ) : null}
          </div>
          {pErr ? <p className="error" role="alert">{pErr}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setProfileOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Lưu thay đổi
            </button>
          </div>
        </form>
      </DialogModal>

      <DialogModal open={pwOpen} title="Đổi mật khẩu" onClose={() => setPwOpen(false)} busy={pwBusy}>
        <form onSubmit={(e) => void handleSavePassword(e)}>
          <div className="form-grid">
            <label className="field">
              Mật khẩu hiện tại
              <input type="password" required value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
            </label>
            <label className="field">
              Mật khẩu mới
              <input type="password" required minLength={6} value={nextPw} onChange={(e) => setNextPw(e.target.value)} />
            </label>
            <label className="field">
              Nhập lại mật khẩu mới
              <input type="password" required minLength={6} value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} />
            </label>
          </div>
          {pwErr ? <p className="error" role="alert">{pwErr}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" disabled={pwBusy} onClick={() => setPwOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary" disabled={pwBusy}>
              {pwBusy ? 'Đang cập nhật...' : 'Cập nhật'}
            </button>
          </div>
        </form>
      </DialogModal>

      <DialogModal
        open={revokePromptOpen}
        title="Bảo mật thiết bị sau đổi mật khẩu"
        onClose={() => setRevokePromptOpen(false)}
      >
        <div className="form-grid">
          <p className="sub">
            {otherDevices.length > 0
              ? `Mật khẩu đã được cập nhật. Hiện có ${otherDevices.length} thiết bị khác đang đăng nhập tài khoản này. Bạn muốn giữ đăng nhập hay đăng xuất toàn bộ thiết bị khác?`
              : 'Mật khẩu đã được cập nhật. Bạn có muốn đăng xuất các thiết bị khác (nếu có) để đảm bảo an toàn?'}
          </p>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setRevokePromptOpen(false)}>
              Giữ đăng nhập
            </button>
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                setRevokePromptOpen(false);
                const services = getFirebaseServices();
                if (!services) {
                  showToast('Đã yêu cầu đăng xuất các thiết bị khác.');
                  return;
                }
                void revokeOtherDeviceSessions(services.db, devices)
                  .then((count) => {
                    showToast(
                      count > 0
                        ? `Đã đăng xuất ${count} thiết bị khác.`
                        : 'Không còn thiết bị khác nào đang hoạt động.'
                    );
                  })
                  .catch(() => {
                    showToast('Không thể đăng xuất thiết bị khác lúc này.');
                  });
              }}
            >
              Đăng xuất thiết bị khác
            </button>
          </div>
        </div>
      </DialogModal>
    </>
  );
}
