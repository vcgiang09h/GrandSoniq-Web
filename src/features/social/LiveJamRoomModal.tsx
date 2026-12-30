import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Artwork, InitialAvatar } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { EmptyState, StatusTag, TierPill } from '@/components/StatusTag';
import { generateLiveJamCode } from '@/features/social/liveJamCode';
import { formatTime } from '@/lib/format';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { LiveJamRoomSnapshot } from '@/lib/repositories';
import type { ListeningRoom, LiveJamQueueItem } from '@/lib/types';

const REACTION_EMOJIS = ['🔥', '❤️', '🎵', '👏', '✨'];

export function LiveJamRoomModal({
  room,
  onClose,
}: {
  room: ListeningRoom | null;
  onClose: () => void;
}) {
  const { role, activeUserId } = useAuth();
  const { data, firestoreRepo, activeUid, artistName, currentProfile, showToast } = useDemoStore();
  const { currentSongId, playerPlaying, playTrack } = useAudio();

  const callerUid = activeUid || activeUserId;
  const profile = currentProfile(role);
  const approvedSongs = useMemo(
    () => data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát'),
    [data.tracks]
  );

  const [remoteRoom, setRemoteRoom] = useState<LiveJamRoomSnapshot | null>(null);
  const [queue, setQueue] = useState<LiveJamQueueItem[]>(() =>
    approvedSongs.slice(0, 3).map((t, idx) => ({
      id: `q-${t.id}`,
      trackId: t.id,
      title: t.name,
      artist: artistName(t),
      duration: t.duration || 210,
      addedBy: idx === 0 ? 'Chủ phòng' : 'Thành viên',
      voters: idx === 1 ? ['u1', 'u2'] : ['u1'],
    }))
  );
  const [selectedSongId, setSelectedSongId] = useState(approvedSongs[0]?.id || '');
  const [allowAdd, setAllowAdd] = useState(true);
  const [allowReorder, setAllowReorder] = useState(false);
  const [allowSkip, setAllowSkip] = useState(false);
  const [reactionCounts, setReactionCounts] = useState<Record<string, number>>({
    '🔥': 4,
    '❤️': 7,
    '🎵': 2,
  });
  const [lastBurst, setLastBurst] = useState<string | null>(null);

  const isSilentAdmin = role === 'admin';

  useEffect(() => {
    if (!room || !firestoreRepo || !activeUid) return;
    // Admin vào phòng Live Jam ở chế độ giám sát ẩn danh: KHÔNG ghi vào member_ids / room_members
    if (!isSilentAdmin) {
      void firestoreRepo.joinLiveJamRoom(room.id, activeUid).catch((err) => {
        showToast(err instanceof Error ? err.message : 'Không thể tham gia phòng Live Jam.');
      });
    }
    const unsubRoom = firestoreRepo.subscribeLiveJamRoom(room.id, (snap) => {
      setRemoteRoom(snap);
      if (snap) {
        setAllowAdd(snap.allowAdd);
        setAllowReorder(snap.allowReorder);
        setAllowSkip(snap.allowSkip);
        setReactionCounts(snap.reactionCounts);
      }
    });
    const unsubQueue = firestoreRepo.subscribeRoomQueue(room.id, (items) => {
      setQueue(items);
    });
    return () => {
      unsubRoom();
      unsubQueue();
    };
  }, [activeUid, firestoreRepo, isSilentAdmin, room, showToast]);

  const effectiveHostId = remoteRoom?.hostId || room?.hostId || '';
  const roomMembers = useMemo(() => {
    if (!room) return [];
    const rawIds = Array.from(
      new Set([effectiveHostId, ...(remoteRoom?.memberIds ?? [])].filter(Boolean))
    );
    return rawIds.map((uid) => {
      const userObj = data.users.find((u) => u.id === uid);
      const isHostMember = uid === effectiveHostId;
      return {
        uid,
        name: userObj?.name || (isHostMember ? room.host || 'Chủ phòng' : 'Người dùng'),
        email: userObj?.email || '',
        avatarUrl: userObj?.avatarUrl,
        isHost: isHostMember,
      };
    });
  }, [data.users, effectiveHostId, remoteRoom?.memberIds, room]);

  if (!room) {
    return <DialogModal open={false} title="" onClose={onClose} children={null} />;
  }

  const effectiveMembersCount = remoteRoom ? remoteRoom.memberIds.length : room.members;
  const effectiveMaxMembers = remoteRoom?.maxMembers || room.maxMembers;
  const effectiveTrackTitle = remoteRoom?.trackTitle || room.track;
  const isHost = effectiveHostId === callerUid || role === 'admin' || (!firestoreRepo && role === 'premium');
  const roomCode = generateLiveJamCode(room.host || 'G', room.id);
  const inviteLink = `grandsoniq://livejam/${roomCode}`;
  const currentTrack =
    approvedSongs.find((t) => t.id === remoteRoom?.trackId || t.name === effectiveTrackTitle) || approvedSongs[0];
  const isPlayingHere = currentTrack && currentSongId === currentTrack.id && playerPlaying;

  const handleCopyInvite = () => {
    void navigator.clipboard?.writeText(inviteLink).catch(() => undefined);
    showToast(`Đã sao chép mã mời ${roomCode}!`);
  };

  const handleTogglePerm = (key: 'allowAdd' | 'allowReorder' | 'allowSkip', value: boolean) => {
    if (key === 'allowAdd') setAllowAdd(value);
    if (key === 'allowReorder') setAllowReorder(value);
    if (key === 'allowSkip') setAllowSkip(value);
    if (firestoreRepo && activeUid) {
      void firestoreRepo.updateLiveJamPermissions(room.id, activeUid, { [key]: value }).catch((err) => {
        showToast(err instanceof Error ? err.message : 'Không thể cập nhật quyền phòng.');
      });
    }
  };

  const handleAddToQueue = () => {
    if (!allowAdd && !isHost) {
      showToast('Chủ phòng hiện đang tắt quyền thêm bài.');
      return;
    }
    const song = approvedSongs.find((t) => t.id === selectedSongId);
    if (!song) return;
    if (queue.some((q) => q.trackId === song.id)) {
      showToast('Bài hát này đã nằm trong hàng đợi Live Jam.');
      return;
    }
    const nextItem: LiveJamQueueItem = {
      id: `${room.id}__${song.id}`,
      trackId: song.id,
      title: song.name,
      artist: artistName(song),
      duration: song.duration || 210,
      addedBy: profile.name,
      voters: [callerUid],
    };
    if (firestoreRepo && activeUid) {
      void firestoreRepo
        .addRoomQueueItem(room.id, nextItem, queue.length + 1, activeUid)
        .then(() => showToast(`Đã thêm "${song.name}" vào hàng đợi.`))
        .catch((err) => showToast(err instanceof Error ? err.message : 'Không thể thêm bài vào hàng đợi.'));
      return;
    }
    setQueue((prev) => [...prev, nextItem]);
    showToast(`Đã thêm "${song.name}" vào hàng đợi.`);
  };

  const handleToggleVote = (item: LiveJamQueueItem) => {
    if (firestoreRepo && activeUid) {
      void firestoreRepo.toggleRoomQueueVote(room.id, item.trackId, activeUid).catch((err) => {
        showToast(err instanceof Error ? err.message : 'Không thể bình chọn bài hát.');
      });
      return;
    }
    setQueue((prev) =>
      prev
        .map((q) => {
          if (q.id !== item.id) return q;
          const voted = q.voters.includes(callerUid);
          return {
            ...q,
            voters: voted ? q.voters.filter((v) => v !== callerUid) : [...q.voters, callerUid],
          };
        })
        .sort((a, b) => b.voters.length - a.voters.length)
    );
  };

  const handleRemoveQueue = (item: LiveJamQueueItem) => {
    if (firestoreRepo && activeUid) {
      void firestoreRepo.removeRoomQueueItem(room.id, item.trackId).catch((err) => {
        showToast(err instanceof Error ? err.message : 'Không thể xóa bài khỏi hàng đợi.');
      });
      return;
    }
    setQueue((prev) => prev.filter((q) => q.id !== item.id));
  };

  const handleReact = (emoji: string) => {
    if (isSilentAdmin) {
      showToast('Chế độ giám sát ẩn danh của Admin không gửi cảm xúc lên phòng.');
      return;
    }
    setLastBurst(emoji);
    window.setTimeout(() => setLastBurst((cur) => (cur === emoji ? null : cur)), 950);
    if (firestoreRepo && activeUid) {
      void firestoreRepo.sendLiveJamReaction(room.id, activeUid, emoji).catch(() => undefined);
      return;
    }
    setReactionCounts((prev) => ({ ...prev, [emoji]: (prev[emoji] ?? 0) + 1 }));
  };

  return (
    <DialogModal open={Boolean(room)} title={`Live Jam · ${room.name}`} onClose={onClose}>
      <div className="lj-header-card">
        <div className="lj-code-row">
          <div>
            <small className="sub">Mã phòng đồng bộ (6 số)</small>
            <strong className="lj-code">{roomCode}</strong>
          </div>
          <div className="tools">
            {isSilentAdmin ? <TierPill tone="warn">Giám sát ẩn danh</TierPill> : null}
            <StatusTag code={room.active ? 'active' : 'removed'} />
            <button type="button" className="btn small" onClick={handleCopyInvite}>
              <Icon name="share" />
              Mời bạn
            </button>
          </div>
        </div>

        <div className="lj-now-playing">
          {currentTrack ? <Artwork item={currentTrack} /> : null}
          <div className="grow">
            <TierPill tone="lime">{(remoteRoom?.isPlaying || room.isPlaying || isPlayingHere) ? 'ĐANG ĐỒNG BỘ' : 'TẠM DỪNG'}</TierPill>
            <h3>{effectiveTrackTitle}</h3>
            <small className="sub">
              Chủ phòng: {room.host} · {effectiveMembersCount}/{effectiveMaxMembers} thành viên ·{' '}
              {isSilentAdmin ? 'Admin không hiển thị trong phòng' : firestoreRepo ? 'Cloud Realtime' : 'Chế độ Demo'}
            </small>
          </div>
          {currentTrack ? (
            <button
              type="button"
              className="btn primary small"
              onClick={() => void playTrack(currentTrack.id, role)}
            >
              <Icon name={isPlayingHere ? 'pause' : 'play'} />
              {isPlayingHere ? 'Dừng' : 'Nghe cùng'}
            </button>
          ) : null}
        </div>

        {/* Reactions */}
        <div className="lj-reactions">
          {REACTION_EMOJIS.map((emoji) => (
            <button key={emoji} type="button" className="lj-react-btn" onClick={() => handleReact(emoji)}>
              <span>{emoji}</span>
              <small>{reactionCounts[emoji] ?? 0}</small>
            </button>
          ))}
          {lastBurst ? <span className="lj-react-burst">{lastBurst}</span> : null}
        </div>
      </div>

      {/* Host Permissions */}
      {isHost ? (
        <section className="lj-section">
          <h4>Quyền của thành viên (Host)</h4>
          <div className="lj-perms-row">
            <label className="lj-perm-pill">
              <input type="checkbox" checked={allowAdd} onChange={(e) => handleTogglePerm('allowAdd', e.target.checked)} />
              Thêm bài vào hàng đợi
            </label>
            <label className="lj-perm-pill">
              <input type="checkbox" checked={allowReorder} onChange={(e) => handleTogglePerm('allowReorder', e.target.checked)} />
              Sắp xếp lại
            </label>
            <label className="lj-perm-pill">
              <input type="checkbox" checked={allowSkip} onChange={(e) => handleTogglePerm('allowSkip', e.target.checked)} />
              Bỏ qua bài
            </label>
          </div>
        </section>
      ) : null}

      {/* Admin Live Jam Members Inspector */}
      {isSilentAdmin ? (
        <section className="lj-section">
          <h4>Thành viên đang tham gia ({roomMembers.length}/{effectiveMaxMembers})</h4>
          {roomMembers.length ? (
            <div className="lj-queue-list">
              {roomMembers.map((m) => (
                <div key={m.uid} className="lj-member-row">
                  <InitialAvatar name={m.name} src={m.avatarUrl} size={38} fallbackToLogo />
                  <div className="grow">
                    <b className="cut">{m.name}</b>
                    <small className="sub cut">{m.email || m.uid}</small>
                  </div>
                  <TierPill tone={m.isHost ? 'lime' : ''}>
                    {m.isHost ? 'Chủ phòng' : 'Thành viên'}
                  </TierPill>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState message="Chưa có thành viên nào trong phòng." />
          )}
        </section>
      ) : null}

      {/* Shared Queue */}
      <section className="lj-section">
        <h4>Hàng đợi chung ({queue.length} bài)</h4>
        {(allowAdd || isHost) && approvedSongs.length ? (
          <div className="lj-add-bar">
            <select value={selectedSongId} onChange={(e) => setSelectedSongId(e.target.value)}>
              {approvedSongs.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} — {artistName(s)}
                </option>
              ))}
            </select>
            <button type="button" className="btn small primary" onClick={handleAddToQueue}>
              <Icon name="plus" />
              Thêm
            </button>
          </div>
        ) : null}

        {queue.length ? (
          <div className="lj-queue-list">
            {queue.map((item, idx) => {
              const voted = item.voters.includes(callerUid);
              return (
                <div key={item.id} className="lj-queue-row">
                  <span className="ai-result-idx">{idx + 1}</span>
                  <div className="grow">
                    <b className="cut">{item.title}</b>
                    <small className="sub cut">
                      {item.artist} · {formatTime(item.duration)} · bởi {item.addedBy}
                    </small>
                  </div>
                  <button
                    type="button"
                    className={`btn small ${voted ? 'primary' : ''}`}
                    onClick={() => handleToggleVote(item)}
                  >
                    ▲ {item.voters.length}
                  </button>
                  {isHost ? (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Xóa khỏi hàng đợi"
                      aria-label="Xóa khỏi hàng đợi"
                      onClick={() => handleRemoveQueue(item)}
                    >
                      <Icon name="close" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState message="Hàng đợi chung đang trống." />
        )}
      </section>
    </DialogModal>
  );
}
