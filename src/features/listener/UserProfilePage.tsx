import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary, isListenerRole } from '@/auth/permissions';
import { InitialAvatar } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { EmptyState, PageHeader, SectionBlock, StatusTag, TierPill } from '@/components/StatusTag';
import { TrackListTable } from '@/components/TrackListTable';
import { num } from '@/lib/format';
import { useDemoStore } from '@/lib/useDemoStore';
import type { RecentPlayRecord } from '@/lib/repositories';
import type { DetailTarget } from '@/features/detail/types';
import type { PlaylistAccess, ProfilePrivacy } from '@/lib/types';

const ACCESS_LABELS: Record<PlaylistAccess, string> = {
  public: 'Công khai',
  link: 'Chỉ người có liên kết',
  private: 'Riêng tư',
  collab: 'Cộng tác',
};

/**
 * Trang Hồ sơ cá nhân của người nghe (`free`, `premium`, `expired`) tham khảo trực tiếp
 * `ProfileScreen.kt` bên Android (không gồm Music DNA theo quy định phiên bản Web).
 */
export function UserProfilePage({
  onInspectTrack,
  onOpenDetail,
}: {
  onInspectTrack: (trackId: string) => void;
  onOpenDetail?: (target: DetailTarget) => void;
}) {
  const { role, firebaseUser, navigate, openAccessModal } = useAuth();
  const {
    data,
    firestoreRepo,
    activeUid,
    currentProfile,
    updateAccountProfile,
    createUserPlaylist,
    showToast,
  } = useDemoStore();

  const s = accessSummary(role);
  const hidePersonalDemographics = role === 'admin' || role === 'editor' || role === 'publisher';
  const profile = currentProfile(role);
  const avatarSrc = firebaseUser?.photoURL || profile.avatarUrl;

  const [recentTab, setRecentTab] = useState<'artists' | 'songs'>('songs');
  const [recentPlays, setRecentPlays] = useState<RecentPlayRecord[]>([]);
  const [privacy, setPrivacy] = useState<ProfilePrivacy>({
    showPlaylists: true,
    showRecentArtists: true,
    showRecentSongs: true,
    showFollowLists: true,
  });

  // Modals
  const [editOpen, setEditOpen] = useState(false);
  const [pName, setPName] = useState(profile.name);
  const [pEmail, setPEmail] = useState(profile.email);
  const [pGender, setPGender] = useState(profile.gender);
  const [pBirth, setPBirth] = useState(profile.birthDate);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [createPlOpen, setCreatePlOpen] = useState(false);
  const [plName, setPlName] = useState('');
  const [plAccess, setPlAccess] = useState<PlaylistAccess>('public');

  useEffect(() => {
    if (!firestoreRepo || !activeUid) return;
    const unsubPlays = firestoreRepo.subscribeRecentPlays(activeUid, setRecentPlays);
    const unsubPrivacy = firestoreRepo.subscribeProfilePrivacy(activeUid, (nextPrivacy) => {
      setPrivacy(nextPrivacy);
    });
    return () => {
      unsubPlays();
      unsubPrivacy();
    };
  }, [activeUid, firestoreRepo]);

  const followingUserIds = data.followingUserIds ?? [];
  const followerUserIds = data.followerUserIds ?? [];
  const followingArtistIds = data.followingArtistIds ?? [];
  const followingPublisherIds = data.followingPublisherIds ?? [];
  const totalFollowingCount =
    followingUserIds.length + followingArtistIds.length + followingPublisherIds.length;

  const approvedSongs = useMemo(
    () => data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát'),
    [data.tracks]
  );

  const recentSongs = useMemo(() => {
    const byId = new Map(approvedSongs.map((t) => [t.id, t]));
    return recentPlays
      .map((p) => byId.get(p.songId))
      .filter((t): t is NonNullable<typeof t> => Boolean(t));
  }, [approvedSongs, recentPlays]);

  const recentArtists = useMemo(() => {
    const artistIds = Array.from(new Set(recentSongs.map((t) => t.artist).filter(Boolean)));
    return artistIds
      .map((id) => data.artists.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a));
  }, [data.artists, recentSongs]);

  if (s.roleKey === 'guest') {
    return (
      <>
        <PageHeader title="Hồ sơ cá nhân" />
        <div className="feature-lock-card">
          <div className="feature-lock-icon">
            <Icon name="people" />
          </div>
          <h2>Đăng nhập để xem hồ sơ</h2>
          <p className="sub">Lưu playlist, theo dõi bạn bè và quản lý quyền riêng tư hồ sơ của bạn.</p>
          <div className="tools" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn primary" onClick={() => openAccessModal()}>
              Đăng nhập ngay
            </button>
          </div>
        </div>
      </>
    );
  }

  const tierLabel = s.isLocked
    ? 'Tài khoản bị khóa'
    : s.isExpired
      ? 'Premium hết hạn'
      : s.effectiveTier === 'premium'
        ? 'Gói Premium'
        : 'Gói Free';

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pName.trim();
    if (!trimmed) return;
    updateAccountProfile(
      role,
      hidePersonalDemographics
        ? { name: trimmed, email: pEmail.trim() }
        : { name: trimmed, email: pEmail.trim(), gender: pGender, birthDate: pBirth }
    );
    setEditOpen(false);
  };

  const handlePrivacyToggle = (key: keyof ProfilePrivacy, value: boolean) => {
    const next: ProfilePrivacy = { ...privacy, [key]: value };
    setPrivacy(next);
    if (firestoreRepo && activeUid) {
      void firestoreRepo
        .updateProfilePrivacy(activeUid, next)
        .then(() => showToast('Đã đồng bộ quyền riêng tư lên Firestore.'))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Không thể lưu quyền riêng tư.'));
      return;
    }
    showToast('Đã cập nhật quyền riêng tư hồ sơ.');
  };

  const handleCreatePlaylist = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = plName.trim();
    if (!trimmed) return;
    createUserPlaylist(trimmed, plAccess, role);
    setPlName('');
    setPlAccess('public');
    setCreatePlOpen(false);
  };

  return (
    <>
      <PageHeader
        title="Hồ sơ cá nhân"
        actions={
          <>
            <button
              type="button"
              className="btn"
              onClick={() => setPrivacyOpen(true)}
            >
              <Icon name="lock" />
              Quyền riêng tư
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setPName(profile.name);
                setPEmail(profile.email);
                setPGender(profile.gender);
                setPBirth(profile.birthDate);
                setEditOpen(true);
              }}
            >
              <Icon name="edit" />
              Chỉnh sửa
            </button>
          </>
        }
      />

      {/* Profile Hero matching Android ProfileScreen.kt */}
      <section className="pub-hero-card">
        <div className="pub-hero-main">
          <div className="pub-hero-avatar">
            <InitialAvatar
              name={profile.name}
              src={avatarSrc}
              size={104}
              fallbackToLogo={isListenerRole(role) || role === 'locked'}
            />
          </div>
          <div className="pub-hero-copy">
            <div className="pub-hero-badges">
              <TierPill tone={s.effectiveTier === 'premium' ? 'lime' : ''}>{tierLabel}</TierPill>
              <StatusTag code={s.isLocked ? 'locked' : s.isExpired ? 'expired' : 'active'} />
            </div>
            <h2>{profile.name}</h2>
            {profile.email ? <small className="sub">{profile.email}</small> : null}
            <div className="tools" style={{ marginTop: 4 }}>
              <button type="button" className="link" onClick={() => navigate('friends')}>
                <b>{num(followerUserIds.length)}</b> người theo dõi
              </button>
              <span className="sub">·</span>
              <button type="button" className="link" onClick={() => navigate('library')}>
                <b>{num(totalFollowingCount)}</b> đang theo dõi
              </button>
              <span className="sub">·</span>
              <button type="button" className="link" onClick={() => navigate('library')}>
                <b>{num(data.favorites.length)}</b> bài hát yêu thích
              </button>
            </div>
          </div>
        </div>

        <div className="pub-hero-kpis">
          <div className="pub-kpi-box">
            <small>Playlist</small>
            <strong>{num(data.userPlaylists.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Bài yêu thích</small>
            <strong>{num(data.favorites.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Người theo dõi</small>
            <strong>{num(followerUserIds.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Đang theo dõi</small>
            <strong>{num(totalFollowingCount)}</strong>
          </div>
        </div>
      </section>

      {/* My Playlists */}
      <SectionBlock
        title="Playlist của tôi"
        count={data.userPlaylists.length}
        action={
          <button
            type="button"
            className="btn small primary"
            onClick={() => {
              setPlName('');
              setPlAccess('public');
              setCreatePlOpen(true);
            }}
          >
            <Icon name="plus" />
            Tạo playlist
          </button>
        }
      >
        {data.userPlaylists.length ? (
          <div className="lib-grid">
            {data.userPlaylists.map((pl) => (
              <article key={pl.id} className="lib-card">
                <h3>{pl.name}</h3>
                <small>
                  {ACCESS_LABELS[pl.access] || 'Riêng tư'} · {pl.songs.length} bài hát
                </small>
                <div className="tools">
                  <button
                    type="button"
                    className="btn small primary"
                    onClick={() =>
                      onOpenDetail
                        ? onOpenDetail({ type: 'playlist', id: pl.id })
                        : navigate('library')
                    }
                  >
                    Xem playlist
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <EmptyState message="Bạn chưa tạo playlist nào." />
        )}
      </SectionBlock>

      {/* Recent Activity (mirroring Android ProfileRecentTab: Songs / Artists) */}
      <SectionBlock
        title="Nghe gần đây"
        action={
          <div className="tabs">
            <button
              type="button"
              className="filter"
              aria-pressed={recentTab === 'songs'}
              onClick={() => setRecentTab('songs')}
            >
              Bài hát ({recentSongs.length})
            </button>
            <button
              type="button"
              className="filter"
              aria-pressed={recentTab === 'artists'}
              onClick={() => setRecentTab('artists')}
            >
              Nghệ sĩ ({recentArtists.length})
            </button>
          </div>
        }
      >
        {recentTab === 'songs' ? (
          <TrackListTable
            tracks={recentSongs}
            onInspectTrack={onInspectTrack}
            emptyMessage="Bạn chưa nghe hoặc yêu thích bài hát nào."
          />
        ) : recentArtists.length ? (
          <div className="pub-roster-grid">
            {recentArtists.map((a) => (
              <button
                key={a.id}
                type="button"
                className="pub-artist-card"
                onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
              >
                <div className="pub-artist-avatar">
                  <InitialAvatar name={a.name} src={a.cover} size={96} />
                </div>
                <div className="pub-artist-name-row">
                  <h3 className="cut">{a.name}</h3>
                  {a.verified ? (
                    <span className="pub-verified-dot" title="Nghệ sĩ đã xác minh">
                      <Icon name="check" />
                    </span>
                  ) : null}
                </div>
                <small className="sub">Nghệ sĩ</small>
              </button>
            ))}
          </div>
        ) : (
          <EmptyState message="Chưa có nghệ sĩ nghe gần đây." />
        )}
      </SectionBlock>

      {/* Edit Profile Modal */}
      <DialogModal open={editOpen} title="Chỉnh sửa hồ sơ" onClose={() => setEditOpen(false)}>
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
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setEditOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Lưu thay đổi
            </button>
          </div>
        </form>
      </DialogModal>

      {/* Privacy Settings Modal (mirroring ProfileSheet.PRIVACY on Android) */}
      <DialogModal open={privacyOpen} title="Quyền riêng tư hồ sơ" onClose={() => setPrivacyOpen(false)}>
        <div className="settings-group" style={{ marginTop: 0 }}>
          {(
            [
              ['showPlaylists', 'Hiển thị playlist công khai', 'Cho phép người khác xem playlist bạn đặt công khai'],
              ['showRecentArtists', 'Hiển thị nghệ sĩ nghe gần đây', 'Chia sẻ các nghệ sĩ bạn nghe gần đây'],
              ['showRecentSongs', 'Hiển thị bài hát nghe gần đây', 'Cho phép bạn bè xem bài hát bạn vừa nghe'],
              ['showFollowLists', 'Hiển thị danh sách theo dõi', 'Cho phép xem danh sách đang theo dõi'],
            ] as Array<[keyof ProfilePrivacy, string, string]>
          ).map(([key, title, desc]) => (
            <div key={key} className="settings-row">
              <div className="s-meta">
                <b>{title}</b>
                <small>{desc}</small>
              </div>
              <label className="gs-toggle">
                <input
                  type="checkbox"
                  checked={privacy[key]}
                  onChange={(e) => handlePrivacyToggle(key, e.target.checked)}
                />
                <span />
              </label>
            </div>
          ))}
        </div>
      </DialogModal>

      {/* Create Playlist Modal */}
      <DialogModal open={createPlOpen} title="Tạo playlist mới" onClose={() => setCreatePlOpen(false)}>
        <form onSubmit={handleCreatePlaylist}>
          <div className="form-grid">
            <label className="field">
              Tên playlist
              <input value={plName} onChange={(e) => setPlName(e.target.value)} required maxLength={100} />
            </label>
            <label className="field">
              Quyền truy cập
              <select value={plAccess} onChange={(e) => setPlAccess(e.target.value as PlaylistAccess)}>
                <option value="public">Công khai</option>
                <option value="link">Chỉ người có liên kết</option>
                <option value="private">Riêng tư</option>
                <option value="collab">Cộng tác</option>
              </select>
            </label>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setCreatePlOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Tạo playlist
            </button>
          </div>
        </form>
      </DialogModal>
    </>
  );
}
