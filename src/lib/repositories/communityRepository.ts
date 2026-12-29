import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  increment,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  COLLECTIONS,
  isRealImageUrl,
  orderConverter,
  subscriptionConverter,
  toEpochMs,
} from '@/lib/repositories/converters';
import type {
  AuditMeta,
  DailyUsageSnapshot,
  FriendProfileRecord,
  LiveJamRoomSnapshot,
  RecentPlayRecord,
} from '@/lib/repositories/StoreRepository';
import type {
  LiveJamQueueItem,
  OrderRecord,
  ProfilePrivacy,
  SubscriptionRecord,
  UserPlaylist,
} from '@/lib/types';

function makePairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('_');
}

function safeRoomDocKey(roomId: string, trackId: string): string {
  return `${roomId}__${trackId}`;
}

function toRecordMap(value: unknown): Record<string, number> {
  if (!value || typeof value !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) out[k] = n;
  }
  return out;
}

/**
 * Các thao tác Firestore (100% chuẩn `snake_case`, tuân thủ chặt `firestore.rules`)
 * cho các module: AI Playlist (tạm để demo), Live Jam Studio, Friends & Blend & Privacy, Comments, Billing.
 */
export function createCommunityRepositoryMethods(
  db: Firestore,
  makeAuditPayload: (audit: AuditMeta, fallbackUid?: string) => Record<string, unknown>
) {
  return {
    // 1. AI Playlist — `user_daily_usage/{uid}__{yyyy-MM-dd}`, `playlists`, `playlist_songs`
    subscribeDailyUsage(
      uid: string,
      dateKey: string,
      onChange: (usage: DailyUsageSnapshot) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const ref = doc(db, COLLECTIONS.userDailyUsage, `${uid}__${dateKey}`);
      return onSnapshot(
        ref,
        (snap) => {
          if (!snap.exists()) {
            onChange({ dateKey, skipsUsed: 0, aiPlaylistsUsed: 0 });
            return;
          }
          const raw = snap.data() as Record<string, unknown>;
          onChange({
            dateKey,
            skipsUsed: Math.max(0, Number(raw.skips_used ?? 0) || 0),
            aiPlaylistsUsed: Math.max(0, Number(raw.ai_playlists_used ?? 0) || 0),
          });
        },
        (err) => onError?.(err)
      );
    },

    async incrementAiPlaylistUsage(uid: string, dateKey: string): Promise<number> {
      const ref = doc(db, COLLECTIONS.userDailyUsage, `${uid}__${dateKey}`);
      return runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) {
          tx.set(ref, {
            user_id: uid,
            date_key: dateKey,
            skips_used: 0,
            ai_playlists_used: 1,
            updated_at: serverTimestamp(),
          });
          return 1;
        }
        const raw = snap.data() as Record<string, unknown>;
        const nextCount = (Number(raw.ai_playlists_used ?? 0) || 0) + 1;
        tx.update(ref, {
          user_id: uid,
          ai_playlists_used: nextCount,
          updated_at: serverTimestamp(),
        });
        return nextCount;
      });
    },

    async saveUserPlaylistWithSongs(
      uid: string,
      playlist: UserPlaylist,
      audit?: AuditMeta
    ): Promise<void> {
      const batch = writeBatch(db);
      const playlistRef = doc(db, COLLECTIONS.playlists, playlist.id);
      batch.set(
        playlistRef,
        {
          id: playlist.id,
          name: playlist.name,
          owner_id: uid,
          category: 'user',
          is_public: playlist.access === 'public',
          is_collaborative: playlist.access === 'collab',
          last_edited_by: uid,
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );
      playlist.songs.forEach((songId, idx) => {
        batch.set(
          doc(db, COLLECTIONS.playlistSongs, `${playlist.id}__${songId}`),
          {
            playlist_id: playlist.id,
            song_id: songId,
            position: idx + 1,
            added_by: uid,
            added_at: serverTimestamp(),
          },
          { merge: true }
        );
      });
      if (audit) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, uid));
      }
      await batch.commit();
    },

    // 2. Lịch sử nghe gần đây — `user_recent_plays`
    async recordRecentPlay(uid: string, songId: string): Promise<void> {
      if (!uid || !songId) return;
      const ref = doc(db, COLLECTIONS.userRecentPlays, `${uid}__${songId}`);
      await setDoc(
        ref,
        {
          user_id: uid,
          song_id: songId,
          played_at: serverTimestamp(),
          play_count_by_user: increment(1),
        },
        { merge: true }
      );
    },

    subscribeRecentPlays(
      uid: string,
      onChange: (plays: RecentPlayRecord[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(
        collection(db, COLLECTIONS.userRecentPlays),
        where('user_id', '==', uid),
        limit(50)
      );
      return onSnapshot(
        q,
        (snap) => {
          const items: RecentPlayRecord[] = snap.docs
            .map((d) => {
              const raw = d.data() as Record<string, unknown>;
              return {
                songId: String(raw.song_id ?? d.id.split('__')[1] ?? ''),
                playCountByUser: Math.max(1, Number(raw.play_count_by_user ?? 1) || 1),
                playedAt: toEpochMs(raw.played_at, 0),
              };
            })
            .filter((p) => Boolean(p.songId))
            .sort((a, b) => b.playedAt - a.playedAt);
          onChange(items);
        },
        (err) => onError?.(err)
      );
    },

    // 3. Live Jam Studio — `listening_rooms`, `room_members`, `room_queue`
    subscribeLiveJamRoom(
      roomId: string,
      onChange: (room: LiveJamRoomSnapshot | null) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      return onSnapshot(
        doc(db, COLLECTIONS.listeningRooms, roomId),
        (snap) => {
          if (!snap.exists()) {
            onChange(null);
            return;
          }
          const raw = snap.data() as Record<string, unknown>;
          onChange({
            id: snap.id,
            title: String(raw.title ?? raw.room_name ?? 'Phòng Live Jam'),
            hostId: String(raw.host_id ?? ''),
            memberIds: Array.isArray(raw.member_ids) ? raw.member_ids.map(String) : [],
            maxMembers: Number(raw.max_members ?? 6) || 6,
            trackId: String(raw.track_id ?? raw.current_song_id ?? ''),
            trackTitle: String(raw.track_title ?? ''),
            trackArtist: String(raw.track_artist ?? ''),
            isPlaying: Boolean(raw.is_playing ?? false),
            positionMs: Number(raw.position_ms ?? 0) || 0,
            allowAdd: raw.allow_add !== false,
            allowReorder: Boolean(raw.allow_reorder ?? false),
            allowSkip: Boolean(raw.allow_skip ?? false),
            reactionCounts: toRecordMap(raw.reaction_counts),
            lastReactionEmoji: typeof raw.last_reaction_emoji === 'string' ? raw.last_reaction_emoji : null,
            lastReactionFrom: typeof raw.last_reaction_from === 'string' ? raw.last_reaction_from : null,
            updatedAt: toEpochMs(raw.updated_at ?? raw.updated_at_server, 0),
          });
        },
        (err) => onError?.(err)
      );
    },

    async joinLiveJamRoom(roomId: string, uid: string): Promise<void> {
      const roomRef = doc(db, COLLECTIONS.listeningRooms, roomId);
      const nowMs = Date.now();
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return;
        const raw = snap.data() as Record<string, unknown>;
        const members = Array.isArray(raw.member_ids) ? raw.member_ids.map(String) : [];
        const maxMembers = Number(raw.max_members ?? 6) || 6;
        const alreadyIn = members.includes(uid);
        if (!alreadyIn && members.length >= maxMembers) {
          throw new Error('Phòng Live Jam đã đạt số thành viên tối đa.');
        }
        if (!alreadyIn) {
          tx.update(roomRef, {
            member_ids: arrayUnion(uid),
            [`last_seen.${uid}`]: serverTimestamp(),
            active_at_ms: nowMs,
          });
        }
      });
      await setDoc(
        doc(db, COLLECTIONS.roomMembers, `${roomId}__${uid}`),
        {
          room_id: roomId,
          user_id: uid,
          joined_at: serverTimestamp(),
        },
        { merge: true }
      );
    },

    async updateLiveJamPermissions(
      roomId: string,
      uid: string,
      patch: { allowAdd?: boolean; allowReorder?: boolean; allowSkip?: boolean }
    ): Promise<void> {
      const payload: Record<string, unknown> = {
        [`last_seen.${uid}`]: serverTimestamp(),
        active_at_ms: Date.now(),
      };
      if (typeof patch.allowAdd === 'boolean') payload.allow_add = patch.allowAdd;
      if (typeof patch.allowReorder === 'boolean') payload.allow_reorder = patch.allowReorder;
      if (typeof patch.allowSkip === 'boolean') payload.allow_skip = patch.allowSkip;
      await updateDoc(doc(db, COLLECTIONS.listeningRooms, roomId), payload);
    },

    async sendLiveJamReaction(roomId: string, uid: string, emoji: string): Promise<void> {
      const roomRef = doc(db, COLLECTIONS.listeningRooms, roomId);
      const nowMs = Date.now();
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(roomRef);
        if (!snap.exists()) return;
        const raw = snap.data() as Record<string, unknown>;
        const counts = toRecordMap(raw.reaction_counts);
        counts[emoji] = (counts[emoji] ?? 0) + 1;
        tx.update(roomRef, {
          reaction_counts: counts,
          last_reaction_emoji: emoji,
          last_reaction_from: uid,
          reaction_at_ms: nowMs,
          [`last_seen.${uid}`]: serverTimestamp(),
          active_at_ms: nowMs,
        });
      });
    },

    subscribeRoomQueue(
      roomId: string,
      onChange: (items: LiveJamQueueItem[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(collection(db, COLLECTIONS.roomQueue), where('room_id', '==', roomId));
      return onSnapshot(
        q,
        (snap) => {
          const items: Array<LiveJamQueueItem & { pos: number }> = snap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              trackId: String(raw.song_id ?? raw.track_id ?? ''),
              title: String(raw.song_title ?? raw.title ?? 'Bài hát'),
              artist: String(raw.artist_name ?? raw.artist ?? ''),
              duration: Number(raw.duration_sec ?? Number(raw.duration_ms ?? 0) / 1000) || 210,
              addedBy: String(raw.added_by_name ?? raw.added_by_uid ?? raw.added_by ?? 'Thành viên'),
              voters: Array.isArray(raw.voters) ? raw.voters.map(String) : [],
              pos: Number(raw.position ?? 0) || 0,
            };
          });
          items.sort((a, b) => b.voters.length - a.voters.length || a.pos - b.pos);
          onChange(items.map(({ pos: _pos, ...rest }) => {
            void _pos;
            return rest;
          }));
        },
        (err) => onError?.(err)
      );
    },

    async addRoomQueueItem(
      roomId: string,
      item: LiveJamQueueItem,
      position: number,
      uid: string
    ): Promise<void> {
      await setDoc(doc(db, COLLECTIONS.roomQueue, safeRoomDocKey(roomId, item.trackId)), {
        room_id: roomId,
        song_id: item.trackId,
        song_title: item.title,
        artist_name: item.artist,
        title: item.title,
        artist: item.artist,
        duration_sec: item.duration,
        position,
        added_by: uid,
        added_by_uid: uid,
        added_by_name: item.addedBy,
        voters: item.voters,
        added_at: serverTimestamp(),
      });
    },

    async toggleRoomQueueVote(roomId: string, trackId: string, uid: string): Promise<void> {
      const ref = doc(db, COLLECTIONS.roomQueue, safeRoomDocKey(roomId, trackId));
      await runTransaction(db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const raw = snap.data() as Record<string, unknown>;
        const voters = Array.isArray(raw.voters) ? raw.voters.map(String) : [];
        const nextVoters = voters.includes(uid)
          ? voters.filter((v) => v !== uid)
          : [...voters, uid];
        tx.update(ref, { voters: nextVoters });
      });
    },

    async removeRoomQueueItem(roomId: string, trackId: string): Promise<void> {
      await deleteDoc(doc(db, COLLECTIONS.roomQueue, safeRoomDocKey(roomId, trackId)));
    },

    // 4. Friends, Follow (`~` key!), Blend & Profile Privacy
    subscribePublicFriends(
      currentUid: string,
      onChange: (friends: FriendProfileRecord[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(collection(db, COLLECTIONS.users), limit(24));
      return onSnapshot(
        q,
        (snap) => {
          const list: FriendProfileRecord[] = snap.docs
            .filter((d) => d.id !== currentUid)
            .map((d) => {
              const raw = d.data() as Record<string, unknown>;
              const avatarRaw = String(raw.avatar_url ?? raw.avatarUrl ?? '');
              return {
                uid: d.id,
                name: String(raw.display_name ?? raw.name ?? 'Người nghe'),
                email: String(raw.email ?? ''),
                ...(isRealImageUrl(avatarRaw) ? { avatarUrl: avatarRaw } : {}),
                isPrivateListening: Boolean(raw.is_private_listening ?? false),
                currentSongId: String(raw.current_song_id ?? ''),
              };
            });
          onChange(list);
        },
        (err) => onError?.(err)
      );
    },

    subscribeFollowingUserIds(
      uid: string,
      onChange: (ids: string[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(
        collection(db, COLLECTIONS.userFollowingUsers),
        where('follower_uid', '==', uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          const ids = snap.docs
            .map((d) => String((d.data() as Record<string, unknown>).target_uid ?? ''))
            .filter(Boolean);
          onChange(ids);
        },
        (err) => onError?.(err)
      );
    },

    subscribeFollowerUserIds(
      uid: string,
      onChange: (ids: string[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(
        collection(db, COLLECTIONS.userFollowingUsers),
        where('target_uid', '==', uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          const ids = snap.docs
            .map((d) => String((d.data() as Record<string, unknown>).follower_uid ?? ''))
            .filter(Boolean);
          onChange(ids);
        },
        (err) => onError?.(err)
      );
    },

    /**
     * Tuân thủ chính xác firestore.rules cho `user_following_users/{follower}~{target}`:
     * CHỈ ghi đúng 3 field: `follower_uid`, `target_uid`, `created_at` (serverTimestamp).
     */
    async toggleFollowUser(
      followerUid: string,
      targetUid: string,
      isCurrentlyFollowing: boolean
    ): Promise<void> {
      const ref = doc(db, COLLECTIONS.userFollowingUsers, `${followerUid}~${targetUid}`);
      if (isCurrentlyFollowing) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          follower_uid: followerUid,
          target_uid: targetUid,
          created_at: serverTimestamp(),
        });
      }
    },

    subscribeFollowingArtistIds(
      uid: string,
      onChange: (ids: string[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(
        collection(db, COLLECTIONS.userFollowingArtists),
        where('user_id', '==', uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          const ids = snap.docs
            .map((d) => String((d.data() as Record<string, unknown>).artist_id ?? ''))
            .filter(Boolean);
          onChange(ids);
        },
        (err) => onError?.(err)
      );
    },

    /**
     * Tuân thủ firestore.rules cho `user_following_artists/{uid}__{artistId}`:
     * ghi `user_id`, `artist_id`, `created_at` (100% snake_case).
     */
    async toggleFollowArtist(
      uid: string,
      artistId: string,
      isCurrentlyFollowing: boolean
    ): Promise<void> {
      const ref = doc(db, COLLECTIONS.userFollowingArtists, `${uid}__${artistId}`);
      if (isCurrentlyFollowing) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          user_id: uid,
          artist_id: artistId,
          created_at: serverTimestamp(),
        });
      }
    },

    subscribeFollowingPublisherIds(
      uid: string,
      onChange: (ids: string[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(
        collection(db, COLLECTIONS.userFollowingPublishers),
        where('user_id', '==', uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          const ids = snap.docs
            .map((d) => String((d.data() as Record<string, unknown>).publisher_id ?? ''))
            .filter(Boolean);
          onChange(ids);
        },
        (err) => onError?.(err)
      );
    },

    /**
     * Tuân thủ firestore.rules cho `user_following_publishers/{uid}__{publisherId}`:
     * ghi `user_id`, `publisher_id`, `created_at` (100% snake_case).
     */
    async toggleFollowPublisher(
      uid: string,
      publisherId: string,
      isCurrentlyFollowing: boolean
    ): Promise<void> {
      const ref = doc(db, COLLECTIONS.userFollowingPublishers, `${uid}__${publisherId}`);
      if (isCurrentlyFollowing) {
        await deleteDoc(ref);
      } else {
        await setDoc(ref, {
          user_id: uid,
          publisher_id: publisherId,
          created_at: serverTimestamp(),
        });
      }
    },

    async saveBlendSession(
      uidA: string,
      uidB: string,
      matchPercent: number,
      blendedSongIds: string[],
      dateKey: string
    ): Promise<void> {
      const pairId = makePairId(uidA, uidB);
      await setDoc(
        doc(db, COLLECTIONS.blends, pairId),
        {
          member_ids: [uidA, uidB].sort(),
          match_percent: matchPercent,
          blended_song_ids: blendedSongIds,
          date_key: dateKey,
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );
    },

    subscribeProfilePrivacy(
      uid: string,
      onChange: (privacy: ProfilePrivacy, isPrivateListening: boolean) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      let latestPrivacy: ProfilePrivacy = {
        showPlaylists: true,
        showRecentArtists: true,
        showRecentSongs: true,
        showFollowLists: true,
      };
      let latestPrivate = false;
      const emit = () => onChange(latestPrivacy, latestPrivate);

      const unsubSettings = onSnapshot(
        doc(db, COLLECTIONS.userSettings, uid),
        (snap) => {
          if (snap.exists()) {
            const raw = snap.data() as Record<string, unknown>;
            latestPrivacy = {
              showPlaylists: raw.show_playlists !== false,
              showRecentArtists: raw.show_recent_artists !== false,
              showRecentSongs: raw.show_recent_songs !== false,
              showFollowLists: raw.show_follow_lists !== false,
            };
          }
          emit();
        },
        (err) => onError?.(err)
      );

      const unsubUser = onSnapshot(
        doc(db, COLLECTIONS.users, uid),
        (snap) => {
          if (snap.exists()) {
            latestPrivate = Boolean((snap.data() as Record<string, unknown>).is_private_listening ?? false);
          }
          emit();
        },
        () => {
          // Non-fatal
        }
      );

      return () => {
        unsubSettings();
        unsubUser();
      };
    },

    /**
     * Tuân thủ firestore.rules: `profile_visibility/{uid}` kiểm tra `getAfter(user_settings/{uid})`,
     * nên BẮT BUỘC ghi cả hai document trong cùng 1 `writeBatch`.
     */
    async updateProfilePrivacy(uid: string, privacy: ProfilePrivacy): Promise<void> {
      const flags = {
        show_playlists: Boolean(privacy.showPlaylists),
        show_recent_artists: Boolean(privacy.showRecentArtists),
        show_recent_songs: Boolean(privacy.showRecentSongs),
        show_follow_lists: Boolean(privacy.showFollowLists),
      };
      const batch = writeBatch(db);
      batch.set(
        doc(db, COLLECTIONS.userSettings, uid),
        {
          user_id: uid,
          language_code: 'vi',
          ...flags,
          updated_at: serverTimestamp(),
        },
        { merge: true }
      );
      batch.set(doc(db, COLLECTIONS.profileVisibility, uid), flags);
      await batch.commit();
    },

    async updatePrivateListening(uid: string, isPrivate: boolean): Promise<void> {
      await setDoc(
        doc(db, COLLECTIONS.users, uid),
        { is_private_listening: isPrivate },
        { merge: true }
      );
    },

    // 5. Billing — `payment_orders` & `subscriptions` (server-only write; client read own docs)
    subscribeUserOrders(
      uid: string,
      onChange: (orders: OrderRecord[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(
        collection(db, COLLECTIONS.orders).withConverter(orderConverter),
        where('user_id', '==', uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          onChange(snap.docs.map((d) => d.data()).sort((a, b) => b.created - a.created));
        },
        (err) => onError?.(err)
      );
    },

    subscribeUserSubscriptions(
      uid: string,
      onChange: (subs: SubscriptionRecord[]) => void,
      onError?: (err: Error) => void
    ): Unsubscribe {
      const q = query(
        collection(db, COLLECTIONS.subscriptions).withConverter(subscriptionConverter),
        where('user_id', '==', uid)
      );
      return onSnapshot(
        q,
        (snap) => {
          onChange(snap.docs.map((d) => d.data()).sort((a, b) => b.endDate - a.endDate));
        },
        (err) => onError?.(err)
      );
    },
  };
}
