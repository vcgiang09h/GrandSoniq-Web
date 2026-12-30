import { useEffect, useRef, useState } from 'react';
import { FIRESTORE_DEMO_ACCOUNTS, FIRESTORE_DEMO_PASSWORD } from '@/auth/demoAccounts';
import { ROLE_KEYS, ROLES } from '@/auth/permissions';
import { useAuth } from '@/auth/useAuth';
import { Artwork, InitialAvatar } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { isFirebaseConfigured } from '@/lib/firebase';
import type { RoleKey } from '@/lib/types';
import { useDemoStore } from '@/lib/useDemoStore';

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.5c-.2 1.2-1.5 3.6-5.5 3.6-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 2.9 14.6 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"
      />
    </svg>
  );
}

function FacebookMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#1877F2"
        d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.2c-1.2 0-1.6.8-1.6 1.5V12h2.7l-.4 2.9h-2.3v7A10 10 0 0 0 22 12z"
      />
    </svg>
  );
}

function FirebaseAuthPanel({
  onClose,
  onGuest,
  onSuccess,
  onSwitchToDemo,
}: {
  onClose: () => void;
  onGuest: () => void;
  onSuccess: () => void;
  onSwitchToDemo: () => void;
}) {
  const {
    role,
    firebaseUser,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signInWithFacebook,
    sendPasswordReset,
    signOutUser,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'signup' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(firebaseUser?.email || '');
  const [password, setPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState<'email' | 'google' | 'facebook' | null>(null);

  if (firebaseUser) {
    return (
      <div className="form-grid">
        <div className="access-profile">
          <InitialAvatar
            name={firebaseUser.displayName}
            src={firebaseUser.photoURL}
            size={44}
            fallbackToLogo={
              role === 'guest' ||
              role === 'free' ||
              role === 'premium' ||
              role === 'expired' ||
              role === 'locked'
            }
          />
          <div className="grow">
            <strong className="cut">{firebaseUser.displayName}</strong>
            <small className="sub cut">{firebaseUser.email || 'Tài khoản Firebase'}</small>
            <small className="access-role-chip">{ROLES[role].label}</small>
          </div>
        </div>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onClose}>
            Đóng
          </button>
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              void signOutUser();
              onClose();
            }}
          >
            Đăng xuất
          </button>
        </div>
      </div>
    );
  }

  const runSocial = async (provider: 'google' | 'facebook') => {
    if (busy) return;
    setError('');
    setNotice('');
    setBusy(provider);
    try {
      if (provider === 'google') {
        await signInWithGoogle();
      } else {
        await signInWithFacebook();
      }
      setBusy(null);
      onSuccess();
    } catch (err) {
      setBusy(null);
      setError(err instanceof Error ? err.message : 'Đăng nhập không thành công.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setNotice('');

    if (mode === 'signup') {
      if (password !== confirmPw) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
      if (!name.trim()) {
        setError('Vui lòng nhập tên hiển thị.');
        return;
      }
    }

    setBusy('email');
    try {
      if (mode === 'reset') {
        await sendPasswordReset(email);
        setBusy(null);
        setNotice('Đã gửi email đặt lại mật khẩu. Vui lòng kiểm tra hộp thư của bạn.');
        return;
      }
      if (mode === 'signup') {
        await signUpWithEmail(email, password, name);
      } else {
        await signInWithEmail(email, password);
      }
      setBusy(null);
      onSuccess();
    } catch (err) {
      setBusy(null);
      setError(err instanceof Error ? err.message : 'Không thể xác thực. Vui lòng thử lại.');
    }
  };

  return (
    <div className="auth-panel">
      <div className="social-auth">
        <button type="button" className="social-btn" disabled={!!busy} onClick={() => void runSocial('google')}>
          <GoogleMark />
          <span>{busy === 'google' ? 'Đang kết nối Google...' : 'Tiếp tục với Google'}</span>
        </button>
        <button type="button" className="social-btn" disabled={!!busy} onClick={() => void runSocial('facebook')}>
          <FacebookMark />
          <span>{busy === 'facebook' ? 'Đang kết nối Facebook...' : 'Tiếp tục với Facebook'}</span>
        </button>
      </div>

      <div className="auth-divider">
        <span>hoặc dùng Email</span>
      </div>

      {mode !== 'reset' ? (
        <div className="access-tabs" role="tablist" aria-label="Tài khoản Email">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login');
              setError('');
              setNotice('');
            }}
          >
            Đăng nhập
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={mode === 'signup' ? 'active' : ''}
            onClick={() => {
              setMode('signup');
              setError('');
              setNotice('');
            }}
          >
            Đăng ký
          </button>
        </div>
      ) : null}

      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          {mode === 'signup' ? (
            <label className="field">
              Tên hiển thị
              <input
                type="text"
                autoComplete="name"
                required
                maxLength={80}
                placeholder="Nguyễn Văn A"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
          ) : null}

          <label className="field">
            Email
            <input
              type="email"
              autoComplete="email"
              required
              placeholder="you@grandsoniq.vn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>

          {mode !== 'reset' ? (
            <label className="field">
              Mật khẩu
              <input
                type="password"
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
                minLength={6}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          ) : null}

          {mode === 'signup' ? (
            <label className="field">
              Nhập lại mật khẩu
              <input
                type="password"
                autoComplete="new-password"
                required
                minLength={6}
                placeholder="••••••••"
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
              />
            </label>
          ) : null}
        </div>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p className="auth-success" role="status">
            {notice}
          </p>
        ) : null}

        <button type="submit" className="access-confirm" disabled={!!busy}>
          {busy === 'email'
            ? 'Đang xử lý...'
            : mode === 'signup'
              ? 'Tạo tài khoản'
              : mode === 'reset'
                ? 'Gửi email khôi phục'
                : 'Đăng nhập'}
          <Icon name="arrow" />
        </button>

        <div className="auth-footer-links">
          {mode === 'reset' ? (
            <button
              type="button"
              className="link"
              onClick={() => {
                setMode('login');
                setError('');
                setNotice('');
              }}
            >
              Quay lại đăng nhập
            </button>
          ) : mode === 'login' ? (
            <button
              type="button"
              className="link"
              onClick={() => {
                setMode('reset');
                setError('');
                setNotice('');
              }}
            >
              Quên mật khẩu?
            </button>
          ) : (
            <span />
          )}
          <button type="button" className="link" disabled={!!busy} onClick={onGuest}>
            Xem với tư cách Khách
          </button>
        </div>
        <button type="button" className="btn access-demo-cta" disabled={!!busy} onClick={onSwitchToDemo}>
          Đăng nhập nhanh tài khoản demo Firestore
        </button>
      </form>
    </div>
  );
}

function FirestoreDemoList({
  onClose,
  onGuest,
}: {
  onClose: () => void;
  onGuest: () => void;
}) {
  const { signInWithEmail, firebaseUser } = useAuth();
  const { data } = useDemoStore();
  const [busyEmail, setBusyEmail] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleLogin = async (email: string) => {
    if (busyEmail) return;
    setError('');
    setBusyEmail(email);
    try {
      await signInWithEmail(email, FIRESTORE_DEMO_PASSWORD);
      setBusyEmail(null);
      onClose();
    } catch (err) {
      setBusyEmail(null);
      setError(err instanceof Error ? err.message : 'Không thể đăng nhập tài khoản demo.');
    }
  };

  return (
    <div>
      <p id="access-help">
        Bấm vào bất kỳ tài khoản demo nào để đăng nhập trực tiếp vào <b>Firebase Auth &amp; Firestore thật</b>.
      </p>
      {error ? (
        <p className="error" role="alert" style={{ marginBottom: 12 }}>
          {error}
        </p>
      ) : null}
      <fieldset className="access-list" aria-label="Tài khoản demo trên Firestore">
        {FIRESTORE_DEMO_ACCOUNTS.map((acc) => {
          const isCurrent = firebaseUser?.email === acc.email;
          const isBusy = busyEmail === acc.email;
          const artistObj = acc.artistId ? data.artists.find((a) => a.id === acc.artistId) : undefined;
          const matchedUser = data.users.find((u) => u.id === acc.uid || (acc.email && u.email === acc.email));
          const avatarUrl = matchedUser?.avatarUrl || artistObj?.cover || undefined;
          return (
            <button
              key={acc.uid}
              type="button"
              disabled={!!busyEmail}
              className={`access-row access-row-btn ${isCurrent ? 'selected' : ''}`}
              onClick={() => void handleLogin(acc.email)}
            >
              <InitialAvatar
                name={acc.displayName}
                src={avatarUrl}
                size={40}
                fallbackToLogo={
                  acc.roleKey === 'guest' ||
                  acc.roleKey === 'free' ||
                  acc.roleKey === 'premium' ||
                  acc.roleKey === 'expired' ||
                  acc.roleKey === 'locked'
                }
              />
              <span className="grow">
                <strong className="cut">{acc.displayName}</strong>
                <small>
                  {isBusy ? 'Đang đăng nhập...' : `${acc.badge} · ${acc.email}`}
                </small>
              </span>
              <Icon name={isCurrent ? 'check' : 'arrow'} />
            </button>
          );
        })}
      </fieldset>
      <button type="button" className="btn access-demo-cta" disabled={!!busyEmail} onClick={onGuest}>
        Khám phá với tư cách Khách
      </button>
    </div>
  );
}

function AccessModalForm({
  initialRole,
  onClose,
  onSelectDemoRole,
}: {
  initialRole: RoleKey;
  onClose: () => void;
  onSelectDemoRole: (role: RoleKey) => void;
}) {
  const { data, currentProfile } = useDemoStore();
  const [selected, setSelected] = useState<RoleKey>(initialRole);
  const [tab, setTab] = useState<'demo' | 'firebase'>(isFirebaseConfigured ? 'firebase' : 'demo');

  return (
    <div>
      <div className="line">
        <h2 id="access-title">Đăng nhập GrandSoniq</h2>
        <button type="button" className="icon-btn" title="Đóng" aria-label="Đóng" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>

      {isFirebaseConfigured ? (
        <div className="access-tabs" role="tablist" aria-label="Phương thức đăng nhập">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'firebase'}
            className={tab === 'firebase' ? 'active' : ''}
            onClick={() => setTab('firebase')}
          >
            Tài khoản thật
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'demo'}
            className={tab === 'demo' ? 'active' : ''}
            onClick={() => setTab('demo')}
          >
            Tài khoản demo
          </button>
        </div>
      ) : null}

      {tab === 'firebase' && isFirebaseConfigured ? (
        <>
          <p id="access-help">Đăng nhập bằng Google, Facebook hoặc Email để đồng bộ dữ liệu thật từ Cloud Firestore.</p>
          <FirebaseAuthPanel
            onClose={onClose}
            onGuest={() => onSelectDemoRole('guest')}
            onSuccess={onClose}
            onSwitchToDemo={() => setTab('demo')}
          />
        </>
      ) : isFirebaseConfigured ? (
        <FirestoreDemoList onClose={onClose} onGuest={() => onSelectDemoRole('guest')} />
      ) : (
        <div>
          <p id="access-help">Bấm trực tiếp vào một tài khoản trải nghiệm để vào ngay không gian tương ứng.</p>
          <fieldset className="access-list" aria-label="Chọn tài khoản">
            {ROLE_KEYS.map((key) => {
              const meta = ROLES[key];
              const p = currentProfile(key);
              const badge =
                meta.status === 'locked'
                  ? 'Tạm khóa'
                  : meta.status === 'expired'
                    ? 'Premium hết hạn'
                    : meta.adminRole
                      ? meta.label
                      : meta.label.replace('Người nghe · ', 'Gói ');
              return (
                <button
                  key={key}
                  type="button"
                  className={`access-row access-row-btn ${selected === key ? 'selected' : ''}`}
                  onClick={() => {
                    setSelected(key);
                    onSelectDemoRole(key);
                  }}
                >
                  {key === 'artist' && data.artists[0] ? (
                    <Artwork item={data.artists[0]} />
                  ) : (
                    <InitialAvatar
                      name={p.name}
                      src={p.avatarUrl}
                      size={40}
                      fallbackToLogo={
                        key === 'guest' ||
                        key === 'free' ||
                        key === 'premium' ||
                        key === 'expired' ||
                        key === 'locked'
                      }
                    />
                  )}
                  <span className="grow">
                    <strong className="cut">{p.name}</strong>
                    <small>
                      {badge}
                      {meta.email ? ` · ${meta.email}` : ''}
                    </small>
                  </span>
                  <Icon name="arrow" />
                </button>
              );
            })}
          </fieldset>
        </div>
      )}
    </div>
  );
}

export function AccessModal() {
  const { accessModalOpen, accessSelectedRole, closeAccessModal, enterDemoRole, role: currentRole } = useAuth();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const initialRole = accessSelectedRole || currentRole;

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (accessModalOpen && !el.open) {
      el.showModal();
      el.scrollTop = 0;
    } else if (!accessModalOpen && el.open) {
      el.close();
    }
  }, [accessModalOpen]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    const el = dialogRef.current;
    if (!el || e.target !== el) return;
    const r = el.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      closeAccessModal();
    }
  };

  return (
    <dialog
      id="access"
      ref={dialogRef}
      aria-labelledby="access-title"
      aria-describedby="access-help"
      onCancel={closeAccessModal}
      onClick={handleBackdropClick}
    >
      <AccessModalForm
        key={`${initialRole}-${String(accessModalOpen)}`}
        initialRole={initialRole}
        onClose={closeAccessModal}
        onSelectDemoRole={(nextRole) => enterDemoRole(nextRole)}
      />
    </dialog>
  );
}
