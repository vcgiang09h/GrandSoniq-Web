import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary, checkPerm } from '@/auth/permissions';
import { Artwork, InitialAvatar } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { EmptyState, PageHeader, SectionBlock, TierPill } from '@/components/StatusTag';
import { useOptionalOpenDetail } from '@/features/detail/detailNavContext';
import { toGenreDetailTarget } from '@/lib/genres';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { FriendProfileRecord } from '@/lib/repositories';
import type { ProfilePrivacy } from '@/lib/types';

interface FriendActivity {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  listeningTrackId: string;
  isPrivate: boolean;
  isFollower: boolean;
  isMutual: boolean;
}

export function FriendsPage({ onInspectTrack }: { onInspectTrack: (trackId: string) => void }) {
  const { role, openAccessModal, navigate } = useAuth();
  const { data, firestoreRepo, activeUid, artistName, toggleFollowUser, showToast } = useDemoStore();
  const { playTrack } = useAudio();
  const openDetail = useOptionalOpenDetail();

  const s = accessSummary(role);
  const socialPerm = checkPerm('SOCIAL_INTERACT', role, data.plans);
  const approvedSongs = useMemo(
    () => data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát'),
    [data.tracks]
  );

  const [remoteFriends, setRemoteFriends] = useState<FriendProfileRecord[]>([]);
  const [privateListening, setPrivateListening] = useState(false);
  const [blendFriend, setBlendFriend] = useState<FriendActivity | null>(null);
  const [privacy, setPrivacy] = useState<ProfilePrivacy>({
    showPlaylists: true,
    showRecentArtists: true,
    showRecentSongs: true,
    showFollowLists: true,
  });

  useEffect(() => {
    if (!firestoreRepo || !activeUid) return;
    const unsubFriends = firestoreRepo.subscribePublicFriends(activeUid, setRemoteFriends);
    const unsubPrivacy = firestoreRepo.subscribeProfilePrivacy(activeUid, (nextPrivacy, isPriv) => {
      setPrivacy(nextPrivacy);
      setPrivateListening(isPriv);
    });
    return () => {
      unsubFriends();
      unsubPrivacy();
    };
  }, [activeUid, firestoreRepo]);

  const followingIds = useMemo(() => data.followingUserIds ?? [], [data.followingUserIds]);
  const followerIds = useMemo(() => data.followerUserIds ?? [], [data.followerUserIds]);

  const friendsList = useMemo<FriendActivity[]>(() => {
    if (!firestoreRepo || !activeUid) return [];
    return remoteFriends.map((u) => {
      const isFollowing = followingIds.includes(u.uid);
      const isFollower = followerIds.includes(u.uid);
      return {
        id: u.uid,
        name: u.name,
        email: u.email,
        avatarUrl: u.avatarUrl,
        listeningTrackId: u.currentSongId || '',
        isPrivate: u.isPrivateListening,
        isFollower,
        isMutual: isFollowing && isFollower,
      };
    });
  }, [activeUid, firestoreRepo, followerIds, followingIds, remoteFriends]);

  if (s.roleKey === 'guest') {
    return (
      <>
        <PageHeader title="Bạn bè & Blend" sub="Xem bạn bè đang nghe gì và phối gu âm nhạc mỗi ngày" />
        <div className="feature-lock-card">
          <div className="feature-lock-icon">
            <Icon name="people" />
          </div>
          <h2>Đăng nhập để kết nối bạn bè</h2>
          <p className="sub">Theo dõi bạn bè, tạo danh sách Blend đo độ hợp gu và bật chế độ nghe riêng tư.</p>
          <div className="tools" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn primary" onClick={() => openAccessModal()}>
              Đăng nhập ngay
            </button>
          </div>
        </div>
      </>
    );
  }

  if (!socialPerm.ok || s.isRestrictedFriendsLiveJam) {
    return (
      <>
        <PageHeader title="Bạn bè & Blend" />
        <EmptyState message={socialPerm.msg || 'Vai trò hiện tại không sử dụng mục Bạn bè và Blend cá nhân.'} />
      </>
    );
  }

  const toggleFollow = (friend: FriendActivity) => {
    toggleFollowUser(friend.id, friend.name, role);
  };

  const handleTogglePrivate = () => {
    const nextVal = !privateListening;
    setPrivateListening(nextVal);
    if (firestoreRepo && activeUid) {
      void firestoreRepo
        .updatePrivateListening(activeUid, nextVal)
        .then(() =>
          showToast(nextVal ? 'Đã bật chế độ nghe riêng tư.' : 'Đã hiển thị trạng thái đang nghe với bạn bè.')
        )
        .catch((err) => showToast(err instanceof Error ? err.message : 'Không thể lưu chế độ nghe riêng tư.'));
      return;
    }
    showToast(nextVal ? 'Đã bật chế độ nghe riêng tư.' : 'Đã hiển thị trạng thái đang nghe với bạn bè.');
  };

  const blendedTracks = blendFriend
    ? approvedSongs.filter((t) => data.favorites.includes(t.id) || t.id === blendFriend.listeningTrackId).slice(0, 5)
    : [];

  const computeBlendScore = (friend: FriendActivity): number => {
    if (!friend.listeningTrackId) return 0;
    return data.favorites.includes(friend.listeningTrackId) ? 85 : 55;
  };

  const handleOpenBlend = (friend: FriendActivity) => {
    setBlendFriend(friend);
    if (firestoreRepo && activeUid) {
      const tracks = approvedSongs
        .filter((t) => data.favorites.includes(t.id) || t.id === friend.listeningTrackId)
        .slice(0, 5);
      const dateKey = new Date().toISOString().slice(0, 10);
      const overlap = computeBlendScore(friend);
      void firestoreRepo
        .saveBlendSession(
          activeUid,
          friend.id,
          overlap,
          tracks.map((t) => t.id),
          dateKey
        )
        .catch(() => undefined);
    }
  };

  const handlePrivacyChange = (key: keyof ProfilePrivacy, value: boolean) => {
    const nextPrivacy: ProfilePrivacy = { ...privacy, [key]: value };
    setPrivacy(nextPrivacy);
    if (firestoreRepo && activeUid) {
      void firestoreRepo
        .updateProfilePrivacy(activeUid, nextPrivacy)
        .then(() => showToast('Đã đồng bộ quyền riêng tư hồ sơ lên Firestore.'))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Không thể lưu quyền riêng tư.'));
      return;
    }
    showToast('Đã cập nhật quyền riêng tư hồ sơ.');
  };

  return (
    <>
      <PageHeader
        title="Bạn bè & Blend"
        sub="Hoạt động nghe nhạc thời gian thực, độ hợp gu & quyền riêng tư hồ sơ"
        actions={
          <button
            type="button"
            className={`btn ${privateListening ? 'primary' : ''}`}
            onClick={handleTogglePrivate}
          >
            <Icon name="lock" />
            {privateListening ? 'Đang ẩn trạng thái' : 'Nghe riêng tư'}
          </button>
        }
      />

      <SectionBlock title={`Đang theo dõi (${followingIds.length}) · Người theo dõi (${followerIds.length})`} action={
        <button type="button" className="link" onClick={() => navigate('rooms')}>
          Vào phòng Live Jam
        </button>
      }>
        {friendsList.length ? (
        <div className="friends-grid">
          {friendsList.map((f) => {
            const isFollowing = followingIds.includes(f.id);
            const song = approvedSongs.find((t) => t.id === f.listeningTrackId);
            return (
              <article key={f.id} className="friend-card">
                <div className="friend-head">
                  <InitialAvatar name={f.name} src={f.avatarUrl} size={44} fallbackToLogo />
                  <div className="grow">
                    <b className="cut">{f.name}</b>
                    <small className="sub cut">{f.email || 'Thành viên GrandSoniq'}</small>
                  </div>
                  {f.isMutual ? (
                    <TierPill tone="lime">Bạn bè</TierPill>
                  ) : f.isFollower ? (
                    <TierPill>Theo dõi bạn</TierPill>
                  ) : null}
                </div>

                {f.isPrivate ? (
                  <div className="friend-listening muted">
                    <Icon name="lock" />
                    <span>Đang nghe ở chế độ riêng tư</span>
                  </div>
                ) : song ? (
                  <div className="friend-listening">
                    <Artwork item={song} />
                    <div className="grow">
                      <button type="button" className="title-link cut" onClick={() => onInspectTrack(song.id)}>
                        {song.name}
                      </button>
                      <small className="sub cut">{artistName(song)}</small>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Nghe cùng bài này"
                      aria-label="Nghe cùng bài này"
                      onClick={() => void playTrack(song.id, role)}
                    >
                      <Icon name="play" />
                    </button>
                  </div>
                ) : (
                  <div className="friend-listening muted">
                    <Icon name="music" />
                    <span>Chưa phát bài hát gần đây</span>
                  </div>
                )}

                <div className="tools" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className={`btn small ${isFollowing ? '' : 'primary'}`}
                    onClick={() => toggleFollow(f)}
                  >
                    {isFollowing ? 'Đang theo dõi' : f.isFollower ? 'Theo dõi lại' : 'Theo dõi'}
                  </button>
                  <button type="button" className="btn small" onClick={() => handleOpenBlend(f)}>
                    <Icon name="sparkles" />
                    Tạo Blend
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        ) : (
          <EmptyState message="Chưa có người dùng khác trên Firebase để hiển thị." />
        )}
      </SectionBlock>

      <SectionBlock title="Quyền riêng tư hồ sơ công khai">
        <div className="settings-group" style={{ marginTop: 0 }}>
          {(
            [
              ['showPlaylists', 'Hiển thị playlist công khai', 'Cho phép bạn bè xem các playlist bạn đặt công khai'],
              ['showRecentArtists', 'Hiển thị nghệ sĩ nghe gần đây', 'Chia sẻ các nghệ sĩ bạn nghe nhiều trong tuần'],
              ['showRecentSongs', 'Hiển thị bài hát nghe gần đây', 'Ẩn nếu bạn không muốn hiển thị lịch sử nghe'],
              ['showFollowLists', 'Hiển thị danh sách theo dõi', 'Cho phép người khác xem danh sách follower/following'],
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
                  onChange={(e) => handlePrivacyChange(key, e.target.checked)}
                />
                <span />
              </label>
            </div>
          ))}
        </div>
      </SectionBlock>

      <DialogModal
        open={Boolean(blendFriend)}
        title={blendFriend ? `Taste Blend · Bạn & ${blendFriend.name}` : ''}
        onClose={() => setBlendFriend(null)}
      >
        {blendFriend ? (
          <div className="form-grid">
            <div className="blend-hero">
              <div className="blend-score">{computeBlendScore(blendFriend)}%</div>
              <div>
                <h3>Danh sách Blend từ dữ liệu nghe nhạc thật</h3>
                <p className="sub">
                  {blendedTracks.length
                    ? `Kết hợp ${blendedTracks.length} bài hát từ danh sách yêu thích của bạn và bài ${blendFriend.name} đang nghe.`
                    : 'Chưa đủ dữ liệu bài hát yêu thích hoặc đang nghe để tạo Blend.'}
                </p>
              </div>
            </div>
            <div className="ai-result-list">
              {blendedTracks.map((t, i) => (
                <div key={t.id} className="ai-result-row">
                  <span className="ai-result-idx">{i + 1}</span>
                  <Artwork item={t} />
                  <div className="grow">
                    <b className="cut">{t.name}</b>
                    <small className="sub cut">
                      {artistName(t)}
                      {t.genre && openDetail ? (
                        <>
                          {' · '}
                          <button
                            type="button"
                            className="sp-genre-link"
                            onClick={() => {
                              setBlendFriend(null);
                              openDetail(toGenreDetailTarget({ id: t.genreId, name: t.genre }));
                            }}
                          >
                            {t.genre}
                          </button>
                        </>
                      ) : t.genre ? (
                        ` · ${t.genre}`
                      ) : null}
                    </small>
                  </div>
                  <button type="button" className="btn small" onClick={() => void playTrack(t.id, role)}>
                    <Icon name="play" />
                    Phát
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </DialogModal>
    </>
  );
}
