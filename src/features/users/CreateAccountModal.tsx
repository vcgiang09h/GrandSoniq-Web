import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { DialogModal } from '@/components/DialogModal';
import { getFirebaseServices, isFirestoreStoreEnabled } from '@/lib/firebase';
import { useDemoStore } from '@/lib/useDemoStore';
import { adminCreateAccount, type CreatableAccountRole } from '@/services/adminUserCreator';

export function CreateAccountModal({
  open,
  defaultRole = 'listener',
  onClose,
}: {
  open: boolean;
  defaultRole?: CreatableAccountRole;
  onClose: () => void;
}) {
  if (!open) return <DialogModal open={false} title="" onClose={onClose} children={null} />;
  return <CreateAccountModalInner key={defaultRole} defaultRole={defaultRole} onClose={onClose} />;
}

function CreateAccountModalInner({
  defaultRole,
  onClose,
}: {
  defaultRole: CreatableAccountRole;
  onClose: () => void;
}) {
  const { role, activeUserId } = useAuth();
  const { data, currentProfile, showToast } = useDemoStore();

  const [cRole, setCRole] = useState<CreatableAccountRole>(defaultRole);
  const [cName, setCName] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cPassword, setCPassword] = useState('');
  const [cTier, setCTier] = useState<'free' | 'premium'>('free');
  const [cArtistMode, setCArtistMode] = useState<'new' | 'link'>('new');
  const [cArtistId, setCArtistId] = useState(data.artists[0]?.id || '');
  const [cArtistName, setCArtistName] = useState('');
  const [cArtistBio, setCArtistBio] = useState('');
  const [cArtistVerified, setCArtistVerified] = useState(false);
  const [cPubMode, setCPubMode] = useState<'new' | 'link'>('new');
  const [cPubId, setCPubId] = useState(data.companies[0]?.id || '');
  const [cPubName, setCPubName] = useState('');
  const [cPubVerified, setCPubVerified] = useState(false);
  const [cErr, setCErr] = useState('');
  const [cBusy, setCBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cBusy) return;
    setCErr('');

    if (!cName.trim() || !cEmail.trim()) {
      setCErr('Vui lòng nhập đầy đủ tên hiển thị và email.');
      return;
    }
    if (cPassword.length < 6) {
      setCErr('Mật khẩu cần tối thiểu 6 ký tự.');
      return;
    }
    if (cRole === 'artist' && cArtistMode === 'link' && !cArtistId) {
      setCErr('Vui lòng chọn nghệ sĩ để liên kết.');
      return;
    }
    if (cRole === 'publisher' && cPubMode === 'link' && !cPubId) {
      setCErr('Vui lòng chọn đơn vị phát hành để liên kết.');
      return;
    }
    if (!isFirestoreStoreEnabled) {
      setCErr('Cần bật kết nối Firebase/Firestore thật để tạo tài khoản mới.');
      return;
    }
    const services = getFirebaseServices();
    if (!services) {
      setCErr('Firebase chưa sẵn sàng.');
      return;
    }

    setCBusy(true);
    try {
      const adminProfile = currentProfile(role);
      await adminCreateAccount(
        services.db,
        services.auth.currentUser?.uid || activeUserId,
        adminProfile.name,
        {
          role: cRole,
          displayName: cName,
          email: cEmail,
          password: cPassword,
          tier: cTier,
          ...(cRole === 'artist'
            ? cArtistMode === 'link'
              ? { existingArtistId: cArtistId }
              : {
                  artistName: cArtistName || cName,
                  artistBio: cArtistBio,
                  artistVerified: cArtistVerified,
                }
            : {}),
          ...(cRole === 'publisher'
            ? cPubMode === 'link'
              ? { existingPublisherId: cPubId }
              : {
                  publisherName: cPubName || cName,
                  publisherVerified: cPubVerified,
                }
            : {}),
        }
      );
      showToast(
        cRole === 'artist'
          ? 'Đã tạo tài khoản Nghệ sĩ thành công.'
          : cRole === 'publisher'
            ? 'Đã tạo tài khoản Nhà phát hành thành công.'
            : cRole === 'editor'
              ? 'Đã tạo tài khoản Biên tập viên thành công.'
              : 'Đã tạo tài khoản Người dùng thành công.'
      );
      onClose();
    } catch (err) {
      setCErr(err instanceof Error ? err.message : 'Không thể tạo tài khoản.');
    } finally {
      setCBusy(false);
    }
  };

  return (
    <DialogModal open={true} title="Tạo tài khoản mới" onClose={onClose} busy={cBusy}>
      <form onSubmit={(e) => void handleSubmit(e)}>
        <div className="form-grid">
          <div className="track-tabs" role="tablist" aria-label="Loại tài khoản">
            {(
              [
                ['listener', 'Người dùng'],
                ['artist', 'Nghệ sĩ'],
                ['publisher', 'Nhà phát hành'],
                ['editor', 'Biên tập viên'],
              ] as Array<[CreatableAccountRole, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={cRole === key}
                className={cRole === key ? 'active' : ''}
                onClick={() => {
                  setCRole(key);
                  setCErr('');
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <label className="field">
            Tên hiển thị
            <input
              value={cName}
              onChange={(e) => setCName(e.target.value)}
              required
              maxLength={100}
              placeholder={
                cRole === 'artist'
                  ? 'Ví dụ: Đen Vâu'
                  : cRole === 'publisher'
                    ? 'Ví dụ: Đại diện Sóng Records'
                    : cRole === 'editor'
                      ? 'Ví dụ: Thảo Linh · Biên tập'
                      : 'Ví dụ: Nguyễn Minh Anh'
              }
            />
          </label>

          <div className="split">
            <label className="field">
              Email đăng nhập
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                required
                maxLength={120}
                placeholder="ten@domain.com"
              />
            </label>
            <label className="field">
              Mật khẩu ban đầu
              <input
                type="password"
                value={cPassword}
                onChange={(e) => setCPassword(e.target.value)}
                required
                minLength={6}
                placeholder="Tối thiểu 6 ký tự"
              />
            </label>
          </div>

          {cRole === 'listener' ? (
            <label className="field">
              Gói nghe nhạc
              <select value={cTier} onChange={(e) => setCTier(e.target.value as 'free' | 'premium')}>
                <option value="free">Free</option>
                <option value="premium">Premium</option>
              </select>
            </label>
          ) : null}

          {cRole === 'artist' ? (
            <>
              <label className="field">
                Hồ sơ nghệ sĩ
                <select
                  value={cArtistMode}
                  onChange={(e) => setCArtistMode(e.target.value as 'new' | 'link')}
                >
                  <option value="new">Tạo hồ sơ nghệ sĩ mới</option>
                  <option value="link" disabled={!data.artists.length}>
                    Liên kết hồ sơ nghệ sĩ có sẵn
                  </option>
                </select>
              </label>

              {cArtistMode === 'link' ? (
                <label className="field">
                  Chọn nghệ sĩ có sẵn
                  <select value={cArtistId} onChange={(e) => setCArtistId(e.target.value)}>
                    {data.artists.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  <label className="field">
                    Nghệ danh (để trống lấy theo tên hiển thị)
                    <input
                      value={cArtistName}
                      onChange={(e) => setCArtistName(e.target.value)}
                      maxLength={100}
                    />
                  </label>
                  <label className="field">
                    Tiểu sử ngắn
                    <textarea
                      rows={2}
                      maxLength={400}
                      value={cArtistBio}
                      onChange={(e) => setCArtistBio(e.target.value)}
                    />
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={cArtistVerified}
                      onChange={(e) => setCArtistVerified(e.target.checked)}
                    />
                    Cấp tích xanh xác minh nghệ sĩ
                  </label>
                </>
              )}
            </>
          ) : null}

          {cRole === 'publisher' ? (
            <>
              <label className="field">
                Đơn vị phát hành
                <select
                  value={cPubMode}
                  onChange={(e) => setCPubMode(e.target.value as 'new' | 'link')}
                >
                  <option value="new">Tạo đơn vị phát hành mới</option>
                  <option value="link" disabled={!data.companies.length}>
                    Liên kết đơn vị có sẵn
                  </option>
                </select>
              </label>

              {cPubMode === 'link' ? (
                <label className="field">
                  Chọn đơn vị phát hành có sẵn
                  <select value={cPubId} onChange={(e) => setCPubId(e.target.value)}>
                    {data.companies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <>
                  <label className="field">
                    Tên đơn vị phát hành
                    <input
                      value={cPubName}
                      onChange={(e) => setCPubName(e.target.value)}
                      required
                      maxLength={120}
                      placeholder="Ví dụ: Sóng Records"
                    />
                  </label>
                  <label className="check-row">
                    <input
                      type="checkbox"
                      checked={cPubVerified}
                      onChange={(e) => setCPubVerified(e.target.checked)}
                    />
                    Cấp tích xanh xác minh đơn vị phát hành
                  </label>
                </>
              )}
            </>
          ) : null}

          {cRole === 'editor' ? (
            <small className="sub">
              Tài khoản Biên tập viên được cấp quyền kiểm duyệt bài hát/album, quản lý nghệ sĩ, playlist biên tập, banner trang chủ và xử lý phản hồi.
            </small>
          ) : null}

          <small className="sub">
            Tài khoản mới được tạo trực tiếp trên Firebase Auth &amp; Firestore bằng phiên phụ — phiên đăng nhập Admin hiện tại không bị đăng xuất.
          </small>
        </div>

        {cErr ? (
          <p className="error" role="alert">
            {cErr}
          </p>
        ) : null}
        <div className="modal-actions">
          <button type="button" className="btn" disabled={cBusy} onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn primary" disabled={cBusy}>
            {cBusy ? 'Đang tạo...' : 'Tạo tài khoản'}
          </button>
        </div>
      </form>
    </DialogModal>
  );
}
