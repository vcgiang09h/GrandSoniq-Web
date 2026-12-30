import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { accessSummary, checkPerm, DEFAULT_PLANS, resolveGuestPreviewSeconds, ROLES } from '@/auth/permissions';
import { extractAdminRoles, type AuthUserDoc } from '@/auth/roleResolver';
import { getFirebaseServices, isFirestoreStoreEnabled } from '@/lib/firebase';
import { norm } from '@/lib/format';
import {
  COLLECTIONS,
  createFirestoreRepository,
  isRealImageUrl,
  localRepository,
  type AuditMeta,
  type FirestoreSyncPort,
} from '@/lib/repositories';
import { toggleFavoriteDoc } from '@/lib/repositories/firestoreRepository';
import { clearStaleLocalSnapshot, createEmptyState, DEFAULT_USER_SETTINGS } from '@/lib/repositories/localRepository';
import type {
  AccountProfile,
  AdminRole,
  BannerTargetType,
  DemoState,
  EditorialList,
  HomeBanner,
  ListeningRoom,
  PlaylistAccess,
  RoleKey,
  TierPlan,
  Track,
  UserSettings,
} from '@/lib/types';
import { DemoStoreContext, type DemoStoreContextValue, type ReviewDecision } from '@/lib/useDemoStore';

function createEmptyFirestoreState(): DemoState {
  return createEmptyState();
}

function isPermissionError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const code = 'code' in err ? String((err as { code: unknown }).code) : '';
  return code === 'permission-denied';
}

function describeFirestoreError(err: unknown, fallback = 'Thao tác Firestore không thành công.'): string {
  if (isPermissionError(err)) {
    return 'Bạn không có quyền thực hiện thao tác này (bị chặn bởi Firestore Rules).';
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function DemoStoreProvider({ children }: { children: React.ReactNode }) {
  const repository = localRepository;
  const firebaseServices = useMemo(() => (isFirestoreStoreEnabled ? getFirebaseServices() : null), []);
  const firestoreRepo = useMemo<FirestoreSyncPort | null>(
    () =>
      firebaseServices
        ? createFirestoreRepository(
            firebaseServices.db,
            firebaseServices.storage,
            () => firebaseServices.auth.currentUser?.uid ?? ''
          )
        : null,
    [firebaseServices]
  );

  const [data, setData] = useState<DemoState>(() =>
    firestoreRepo ? createEmptyFirestoreState() : repository.loadInitial()
  );
  const [mediaURLs, setMediaURLs] = useState<Map<string, string>>(() => new Map());
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeUid, setActiveUid] = useState<string | null>(null);

  const timerRef = useRef<number | undefined>(undefined);
  const loadedKeysRef = useRef<boolean>(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setToastMessage(null), 3000);
  }, []);

  const runRemote = useCallback(
    (task: Promise<unknown>, successToast?: string) => {
      void task
        .then(() => {
          if (successToast) showToast(successToast);
        })
        .catch((err) => {
          showToast(describeFirestoreError(err));
        });
    },
    [showToast]
  );

  // Local mode: restore IndexedDB media assets
  useEffect(() => {
    if (firestoreRepo) return;
    if (loadedKeysRef.current) return;
    loadedKeysRef.current = true;
    const keys = [...data.tracks, ...data.artists, ...data.lists]
      .flatMap((item) => [item.cover, 'audio' in item ? item.audio : undefined])
      .filter((k): k is string => !!k);
    if (!keys.length) return;
    repository.loadMediaAssets(keys).then((entries) => {
      if (!entries.length) return;
      setMediaURLs((prev) => {
        const next = new Map(prev);
        for (const [k, url] of entries) next.set(k, url);
        return next;
      });
    });
  }, [data.artists, data.lists, data.tracks, firestoreRepo, repository]);

  // Clear any legacy local demo snapshot so only live Firebase data is shown.
  useEffect(() => {
    clearStaleLocalSnapshot();
  }, []);

  // Firestore mode: realtime subscriptions & paginated log loading
  useEffect(() => {
    if (!firebaseServices || !firestoreRepo) return;

    let unsubStore: (() => void) | null = null;
    let unsubUserDoc: (() => void) | null = null;
    let unsubUsersAdmin: (() => void) | null = null;
    let unsubFollowArtists: (() => void) | null = null;
    let unsubFollowPublishers: (() => void) | null = null;
    let unsubFollowUsers: (() => void) | null = null;
    let unsubFollowers: (() => void) | null = null;
    let subScopeKey = '';

    const cleanupDataSubs = () => {
      unsubStore?.();
      unsubUserDoc?.();
      unsubUsersAdmin?.();
      unsubFollowArtists?.();
      unsubFollowPublishers?.();
      unsubFollowUsers?.();
      unsubFollowers?.();
      unsubStore = null;
      unsubUserDoc = null;
      unsubUsersAdmin = null;
      unsubFollowArtists = null;
      unsubFollowPublishers = null;
      unsubFollowUsers = null;
      unsubFollowers = null;
      subScopeKey = '';
    };

    const startScopedSubscribe = (
      uid: string | undefined,
      role: AdminRole | null,
      artistId?: string,
      publisherId?: string
    ) => {
      const nextKey = `${uid ?? ''}|${role ?? ''}|${artistId ?? ''}|${publisherId ?? ''}`;
      if (nextKey === subScopeKey) return;
      subScopeKey = nextKey;
      unsubStore?.();
      unsubStore = firestoreRepo.subscribe(
        {
          onPatch: (patch) => {
            setData((prev) => ({
              ...prev,
              ...patch,
              ...(patch.userSettings ? { userSettings: { ...prev.userSettings, ...patch.userSettings } } : {}),
            }));
          },
          onError: (err) => {
            if (!isPermissionError(err)) {
              showToast(describeFirestoreError(err, 'Không thể đồng bộ dữ liệu Firestore.'));
            }
          },
        },
        { uid, role, artistId, publisherId }
      );
    };

    const unsubAuth = onAuthStateChanged(firebaseServices.auth, (fbUser) => {
      cleanupDataSubs();
      const uid = fbUser?.uid ?? null;
      setActiveUid(uid);

      // Start with safe public/listener-scoped subscription immediately
      startScopedSubscribe(uid ?? undefined, null);

      if (!uid || !fbUser) {
        setData((prev) => ({
          ...prev,
          favorites: [],
          followingArtistIds: [],
          followingPublisherIds: [],
          followingUserIds: [],
          followerUserIds: [],
          userPlaylists: [],
          reports: [],
          artistReports: [],
          rooms: [],
          orders: [],
          subscriptions: [],
          users: [],
          audit: [],
          exports: [],
          accountProfiles: {},
          userSettings: { ...DEFAULT_USER_SETTINGS },
        }));
        return;
      }

      unsubFollowArtists = firestoreRepo.subscribeFollowingArtistIds(uid, (ids) => {
        setData((prev) => ({ ...prev, followingArtistIds: ids }));
      });
      unsubFollowPublishers = firestoreRepo.subscribeFollowingPublisherIds(uid, (ids) => {
        setData((prev) => ({ ...prev, followingPublisherIds: ids }));
      });
      unsubFollowUsers = firestoreRepo.subscribeFollowingUserIds(uid, (ids) => {
        setData((prev) => ({ ...prev, followingUserIds: ids }));
      });
      unsubFollowers = firestoreRepo.subscribeFollowerUserIds(uid, (ids) => {
        setData((prev) => ({ ...prev, followerUserIds: ids }));
      });

      const baseAvatar = fbUser.photoURL && isRealImageUrl(fbUser.photoURL) ? fbUser.photoURL : undefined;
      const baseProf: AccountProfile = {
        name: fbUser.displayName || fbUser.email?.split('@')[0] || undefined,
        email: fbUser.email || undefined,
        ...(baseAvatar ? { avatarUrl: baseAvatar } : {}),
      };
      if (baseProf.name || baseProf.email) {
        setData((prev) => ({
          ...prev,
          accountProfiles: {
            ...prev.accountProfiles,
            free: baseProf,
            premium: baseProf,
            artist: baseProf,
            publisher: baseProf,
            editor: baseProf,
            admin: baseProf,
          },
        }));
      }

      let extraRoleCodes: string[] = [];
      void Promise.allSettled(
        (['admin', 'editor', 'publisher', 'artist'] as const).map((r) =>
          getDoc(doc(firebaseServices.db, COLLECTIONS.userRoles, `${uid}__${r}`))
        )
      ).then((results) => {
        const codes: string[] = [];
        (['admin', 'editor', 'publisher', 'artist'] as const).forEach((r, idx) => {
          const res = results[idx];
          if (res.status === 'fulfilled' && res.value.exists()) codes.push(r);
        });
        extraRoleCodes = codes;
        if (codes.includes('admin')) startScopedSubscribe(uid, 'admin');
        else if (codes.includes('editor')) startScopedSubscribe(uid, 'editor');
      });

      unsubUserDoc = onSnapshot(
        doc(firebaseServices.db, COLLECTIONS.users, uid),
        (snap) => {
          if (!snap.exists()) return;
          const raw = snap.data() as Record<string, unknown>;
          const allRoles = extractAdminRoles(raw as AuthUserDoc, extraRoleCodes);
          const userRole: AdminRole = allRoles.includes('admin')
            ? 'admin'
            : allRoles.includes('editor')
              ? 'editor'
              : allRoles.includes('publisher')
                ? 'publisher'
                : allRoles.includes('artist')
                  ? 'artist'
                  : 'listener';
          const managedArtists = Array.isArray(raw.managed_artist_ids) ? raw.managed_artist_ids : [];
          const artistId =
            (typeof raw.artist_id === 'string' && raw.artist_id) ||
            (typeof managedArtists[0] === 'string' ? managedArtists[0] : undefined);
          const publisherId = typeof raw.publisher_id === 'string' ? raw.publisher_id : undefined;

          startScopedSubscribe(uid, userRole, artistId, publisherId);

          const patch: Partial<DemoState> = {};
          const favRaw = raw.favorite_song_ids ?? raw.favoriteSongIds ?? raw.favorites;
          if (Array.isArray(favRaw)) {
            patch.favorites = favRaw.map(String);
          }
          if (raw.settings && typeof raw.settings === 'object') {
            patch.userSettings = { ...DEFAULT_USER_SETTINGS, ...(raw.settings as Partial<UserSettings>) };
          }

          const nestedProfile =
            raw.profile && typeof raw.profile === 'object' ? (raw.profile as AccountProfile) : {};
          const rawAvatarCandidate =
            nestedProfile.avatarUrl ||
            (typeof raw.avatar_url === 'string' && raw.avatar_url) ||
            (typeof raw.avatarUrl === 'string' && raw.avatarUrl) ||
            fbUser.photoURL ||
            '';
          const mergedProf: AccountProfile = {
            name:
              nestedProfile.name ||
              (typeof raw.display_name === 'string' && raw.display_name) ||
              (typeof raw.displayName === 'string' && raw.displayName) ||
              (typeof raw.name === 'string' && raw.name) ||
              fbUser.displayName ||
              fbUser.email?.split('@')[0] ||
              undefined,
            email:
              nestedProfile.email ||
              (typeof raw.email === 'string' && raw.email) ||
              fbUser.email ||
              undefined,
            ...(isRealImageUrl(rawAvatarCandidate) ? { avatarUrl: rawAvatarCandidate } : {}),
            gender: nestedProfile.gender,
            birthDate: nestedProfile.birthDate,
          };

          setData((prev) => ({
            ...prev,
            ...patch,
            accountProfiles: {
              ...prev.accountProfiles,
              free: mergedProf,
              premium: mergedProf,
              artist: mergedProf,
              publisher: mergedProf,
              editor: mergedProf,
              admin: mergedProf,
            },
          }));

          if (userRole === 'admin') {
            if (!unsubUsersAdmin) {
              unsubUsersAdmin = firestoreRepo.subscribeUsersAdmin(
                (users) => {
                  setData((prev) => ({ ...prev, users }));
                },
                (err) => {
                  console.warn('[Firestore] Lỗi đọc collection "users":', err);
                }
              );
            }

            void Promise.allSettled([
              firestoreRepo.fetchPagedAudit(50),
              firestoreRepo.fetchPagedOrders(50),
              firestoreRepo.fetchPagedSubscriptions(50),
              firestoreRepo.fetchPagedExports(50),
            ]).then(([auditRes, ordersRes, subsRes, exportsRes]) => {
              setData((prev) => ({
                ...prev,
                audit: auditRes.status === 'fulfilled' ? auditRes.value : prev.audit,
                orders: ordersRes.status === 'fulfilled' ? ordersRes.value : prev.orders,
                subscriptions: subsRes.status === 'fulfilled' ? subsRes.value : prev.subscriptions,
                exports: exportsRes.status === 'fulfilled' ? exportsRes.value : prev.exports,
              }));
            });
          }
        },
        (err) => {
          console.warn('[Firestore] Lỗi đọc users/{uid}:', err);
        }
      );
    });

    return () => {
      cleanupDataSubs();
      unsubAuth();
    };
  }, [firebaseServices, firestoreRepo, showToast]);

  const commit = useCallback(
    (updater: (prev: DemoState) => DemoState, opts?: { toast?: string; audit?: AuditMeta }) => {
      setData((prev) => {
        let next = updater(prev);
        if (opts?.audit && opts.audit.what) {
          const entry = {
            who: ROLES[opts.audit.role].displayName,
            what: opts.audit.what,
            target: opts.audit.target,
            note: opts.audit.note ?? '',
            at: Date.now(),
          };
          next = { ...next, audit: [entry, ...next.audit] };
        }
        if (!firestoreRepo) {
          repository.persistSnapshot(next);
        }
        if (opts?.toast) {
          showToast(opts.toast);
        }
        return next;
      });
    },
    [firestoreRepo, repository, showToast]
  );

  const saveFiles = useCallback(
    async (files: Array<[string, File]>, folder?: string): Promise<Map<string, string>> => {
      if (!files.length) return new Map();

      if (firestoreRepo) {
        const uploaded = await firestoreRepo.uploadMedia(files, folder);
        const urlMap = new Map<string, string>();
        for (const { key, url } of uploaded) {
          urlMap.set(key, url);
        }
        setMediaURLs((prev) => {
          const next = new Map(prev);
          for (const [k, url] of urlMap.entries()) next.set(k, url);
          return next;
        });
        return urlMap;
      }

      const entries = await repository.saveMediaAssets(files, folder);
      setMediaURLs((prev) => {
        const next = new Map(prev);
        for (const [k, url] of entries) next.set(k, url);
        return next;
      });
      return new Map();
    },
    [firestoreRepo, repository]
  );

  const artistName = useCallback(
    (t: Track) => data.artists.find((a) => a.id === t.artist)?.name || t.artistName || '',
    [data.artists]
  );
  const companyName = useCallback(
    (t: Track) => data.companies.find((c) => c.id === t.publisher)?.name || t.publisherName || '—',
    [data.companies]
  );
  const visibleLists = useCallback(() => data.lists.filter((l) => !l.removed), [data.lists]);
  const publishedSongs = useCallback(
    () => data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát').sort((a, b) => b.plays - a.plays),
    [data.tracks]
  );

  const currentProfile = useCallback(
    (roleKey: RoleKey) => {
      const r = ROLES[roleKey] || ROLES.guest;
      const saved = data.accountProfiles?.[roleKey] || {};
      const avatarCandidate =
        saved.avatarUrl || (roleKey === 'artist' ? data.artists[0]?.cover || undefined : undefined);
      const isStaffNoDemo = roleKey === 'admin' || roleKey === 'editor' || roleKey === 'publisher';
      return {
        name: saved.name || (roleKey === 'artist' ? data.artists[0]?.name || r.displayName : r.displayName),
        email: saved.email || r.email || '',
        avatarUrl: avatarCandidate && isRealImageUrl(avatarCandidate) ? avatarCandidate : undefined,
        gender: isStaffNoDemo ? '' : saved.gender || 'Chưa cập nhật',
        birthDate: isStaffNoDemo ? '' : saved.birthDate || '',
      };
    },
    [data.accountProfiles, data.artists]
  );

  const effectiveQualityLabel = useCallback(
    (roleKey: RoleKey) => {
      const s = accessSummary(roleKey);
      if (s.roleKey === 'guest') return `Nghe thử ${resolveGuestPreviewSeconds(data.plans)} giây`;
      if (data.userSettings?.dataSaver) return 'Chuẩn 128 kbps';
      const pref = data.userSettings?.streamQuality || 'high';
      if (s.effectiveTier === 'free') return 'Chuẩn 128 kbps';
      return pref === 'lossless' ? 'Lossless' : pref === 'normal' ? 'Chuẩn 128 kbps' : 'Cao 320 kbps';
    },
    [data.plans, data.userSettings]
  );

  const auditMeta = useCallback(
    (role: RoleKey, what: string, target: string, note?: string): AuditMeta => ({
      role,
      what,
      target,
      note,
      actorUid: activeUid ?? undefined,
    }),
    [activeUid]
  );

  const saveTrack = useCallback(
    (track: Track, isNew: boolean, actionLabel: string, role: RoleKey) => {
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.saveTrack(track, isNew, auditMeta(role, actionLabel, track.name)),
          `${actionLabel} thành công.`
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          tracks: isNew ? [track, ...prev.tracks] : prev.tracks.map((t) => (t.id === track.id ? track : t)),
        }),
        { toast: `${actionLabel} thành công.`, audit: { role, what: actionLabel, target: track.name } }
      );
    },
    [auditMeta, commit, firestoreRepo, runRemote]
  );

  const recordPlay = useCallback(
    (songId: string) => {
      if (!firestoreRepo) return;
      const track = data.tracks.find((t) => t.id === songId);
      if (!track || track.kind !== 'Bài hát' || track.status !== 'approved') return;
      void firestoreRepo.incrementPlayCount(songId).catch(() => undefined);
      if (activeUid) {
        void firestoreRepo.recordRecentPlay(activeUid, songId).catch(() => undefined);
      }
    },
    [activeUid, data.tracks, firestoreRepo]
  );

  const reviewTrack = useCallback(
    (trackId: string, decision: ReviewDecision, note: string, role: RoleKey) => {
      const track = data.tracks.find((t) => t.id === trackId);
      if (!track) return;
      const label = decision === 'approve' ? 'Duyệt phát hành' : decision === 'reject' ? 'Từ chối' : 'Gỡ nội dung';
      const nextStatus = decision === 'approve' ? 'approved' : decision === 'reject' ? 'rejected' : 'removed';

      if (firestoreRepo) {
        runRemote(
          firestoreRepo.reviewTrack({
            trackId,
            decision,
            note,
            reviewerName: ROLES[role].displayName,
            audit: auditMeta(role, label, track.name, note),
          }),
          'Đã cập nhật trạng thái bản phát hành.'
        );
        return;
      }

      commit(
        (prev) => {
          const reviewer = ROLES[role].displayName;
          const childIds = decision === 'approve' && track.kind === 'Album' ? track.songs : [];
          return {
            ...prev,
            tracks: prev.tracks.map((t) => {
              if (t.id === track.id) {
                return { ...t, note, status: nextStatus, created: Date.now(), reviewer };
              }
              if (childIds.includes(t.id) && t.status === 'pending') {
                return { ...t, status: 'approved', reviewer };
              }
              return t;
            }),
          };
        },
        { toast: 'Đã cập nhật trạng thái bản phát hành.', audit: { role, what: label, target: track.name, note } }
      );
    },
    [auditMeta, commit, data.tracks, firestoreRepo, runRemote]
  );

  const resolveReport = useCallback(
    (reportId: string, result: 'dismissed' | 'resolved', note: string, role: RoleKey) => {
      const selected = data.reports.find((r) => r.id === reportId);
      if (!selected) return;
      const nextSpot = visibleLists().find((x) => x.enabled && x.id !== selected.target)?.id;

      if (firestoreRepo) {
        runRemote(
          firestoreRepo.resolveReport({
            reportId,
            result,
            note,
            targetId: selected.target,
            kind: selected.kind,
            nextSpotlightId:
              result === 'resolved' && data.spotlight === selected.target && nextSpot ? nextSpot : undefined,
            audit: {
              role,
              what: result === 'resolved' ? 'Gỡ nội dung' : 'Bỏ qua báo cáo',
              target: selected.name,
              note,
            },
          }),
          'Đã xử lý báo cáo.'
        );
        return;
      }

      commit(
        (prev) => ({
          ...prev,
          reports: prev.reports.map((r) =>
            r.id === reportId
              ? { ...r, status: result, note, hidden: result === 'resolved' && r.kind === 'Bình luận' }
              : r
          ),
          tracks:
            result === 'resolved' && selected.target
              ? prev.tracks.map((t) => (t.id === selected.target ? { ...t, status: 'removed', note } : t))
              : prev.tracks,
          lists:
            result === 'resolved' && selected.target
              ? prev.lists.map((l) => (l.id === selected.target ? { ...l, removed: true } : l))
              : prev.lists,
          spotlight:
            result === 'resolved' && prev.spotlight === selected.target && nextSpot ? nextSpot : prev.spotlight,
        }),
        {
          toast: 'Đã xử lý báo cáo.',
          audit: {
            role,
            what: result === 'resolved' ? 'Gỡ nội dung' : 'Bỏ qua báo cáo',
            target: selected.name,
            note,
          },
        }
      );
    },
    [commit, data.reports, data.spotlight, firestoreRepo, runRemote, visibleLists]
  );

  const saveEditorialList = useCallback(
    (id: string, patch: { name: string; enabled: boolean; art: number; cover: string | null }, role: RoleKey) => {
      if (firestoreRepo) {
        const existing = data.lists.find((l) => l.id === id);
        if (!existing) return;
        runRemote(
          firestoreRepo.saveEditorialList(
            { ...existing, ...patch },
            { role, what: 'Chỉnh sửa playlist', target: patch.name }
          ),
          'Đã lưu playlist.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          lists: prev.lists.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        }),
        { toast: 'Đã lưu playlist.', audit: { role, what: 'Chỉnh sửa playlist', target: patch.name } }
      );
    },
    [commit, data.lists, firestoreRepo, runRemote]
  );

  const updateSpotlight = useCallback(
    (listId: string, role: RoleKey) => {
      const target = visibleLists().find((l) => l.enabled && l.id === listId);
      if (!target) return;
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.updateDiscoveryConfig(
            { spotlight: listId },
            { role, what: 'Xuất bản tiêu điểm', target: target.name }
          ),
          'Đã đổi playlist tiêu điểm.'
        );
        return;
      }
      commit((prev) => ({ ...prev, spotlight: listId }), {
        toast: 'Đã đổi playlist tiêu điểm.',
        audit: { role, what: 'Xuất bản tiêu điểm', target: target.name },
      });
    },
    [commit, firestoreRepo, runRemote, visibleLists]
  );

  const reorderEditorialLists = useCallback(
    (orderedIds: string[], movedName: string, newPosition: number, role: RoleKey) => {
      if (firestoreRepo) {
        showToast('Thứ tự playlist biên tập đang dùng thứ tự mặc định của Firestore.');
        return;
      }
      commit(
        (prev) => {
          const map = new Map<string, EditorialList>(prev.lists.map((l) => [l.id, l]));
          const reordered = orderedIds.map((id) => map.get(id)).filter((l): l is EditorialList => !!l);
          return { ...prev, lists: [...reordered, ...prev.lists.filter((l) => l.removed)] };
        },
        {
          toast: 'Đã lưu thứ tự mới.',
          audit: { role, what: 'Sắp xếp playlist', target: movedName, note: `Vị trí ${newPosition}` },
        }
      );
    },
    [commit, firestoreRepo, showToast]
  );

  const reorderRanking = useCallback(
    (orderedIds: string[], movedName: string, newPosition: number, role: RoleKey) => {
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.updateDiscoveryConfig(
            { ranking: orderedIds },
            { role, what: 'Cập nhật thứ hạng', target: movedName, note: `Vị trí ${newPosition}` }
          ),
          'Đã lưu thứ tự mới.'
        );
        return;
      }
      commit((prev) => ({ ...prev, ranking: orderedIds }), {
        toast: 'Đã lưu thứ tự mới.',
        audit: { role, what: 'Cập nhật thứ hạng', target: movedName, note: `Vị trí ${newPosition}` },
      });
    },
    [commit, firestoreRepo, runRemote]
  );

  const addToRanking = useCallback(
    (trackId: string, role: RoleKey) => {
      const target = data.tracks.find((t) => t.id === trackId);
      if (!target) return;
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.updateDiscoveryConfig(
            { ranking: [...data.ranking, trackId] },
            { role, what: 'Thêm vào bảng xếp hạng', target: target.name }
          ),
          'Đã thêm bài vào bảng xếp hạng.'
        );
        return;
      }
      commit((prev) => ({ ...prev, ranking: [...prev.ranking, trackId] }), {
        toast: 'Đã thêm bài vào bảng xếp hạng.',
        audit: { role, what: 'Thêm vào bảng xếp hạng', target: target.name },
      });
    },
    [commit, data.ranking, data.tracks, firestoreRepo, runRemote]
  );

  const removeFromRanking = useCallback(
    (trackId: string, role: RoleKey) => {
      const target = data.tracks.find((t) => t.id === trackId);
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.updateDiscoveryConfig(
            { ranking: data.ranking.filter((k) => k !== trackId) },
            { role, what: 'Bỏ khỏi bảng xếp hạng', target: target?.name || trackId }
          ),
          'Đã bỏ bài khỏi bảng xếp hạng.'
        );
        return;
      }
      commit((prev) => ({ ...prev, ranking: prev.ranking.filter((k) => k !== trackId) }), {
        toast: 'Đã bỏ bài khỏi bảng xếp hạng.',
        audit: { role, what: 'Bỏ khỏi bảng xếp hạng', target: target?.name || trackId },
      });
    },
    [commit, data.ranking, data.tracks, firestoreRepo, runRemote]
  );

  const updatePlanTier = useCallback(
    (index: number, nextPlan: TierPlan, auditNote: string | undefined, role: RoleKey) => {
      const basePlans = data.plans.length >= 3 ? data.plans : DEFAULT_PLANS;
      const nextPlans = basePlans.map((p, i) => (i === index ? nextPlan : p));
      if (firestoreRepo) {
        setData((prev) => ({ ...prev, plans: nextPlans }));
        runRemote(
          firestoreRepo.updateDiscoveryConfig(
            { plans: nextPlans },
            auditNote ? { role, what: 'Cập nhật hạn mức', target: nextPlan.name, note: auditNote } : undefined
          ),
          'Đã lưu hạn mức.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          plans: nextPlans,
        }),
        {
          toast: 'Đã lưu hạn mức.',
          audit: auditNote ? { role, what: 'Cập nhật hạn mức', target: nextPlan.name, note: auditNote } : undefined,
        }
      );
    },
    [commit, data.plans, firestoreRepo, runRemote]
  );

  const saveArtistProfile = useCallback(
    (artistId: string, patch: { name: string; bio: string; verified?: boolean; cover: string | null }, role: RoleKey) => {
      if (firestoreRepo) {
        const existing = data.artists.find((a) => a.id === artistId);
        if (!existing) return;
        runRemote(
          firestoreRepo.saveArtistProfile(
            {
              ...existing,
              name: patch.name,
              bio: patch.bio,
              verified: patch.verified ?? existing.verified,
              cover: patch.cover,
            },
            { role, what: 'Cập nhật hồ sơ nghệ sĩ', target: patch.name }
          ),
          'Đã lưu hồ sơ nghệ sĩ.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          artists: prev.artists.map((a) =>
            a.id === artistId
              ? { ...a, name: patch.name, bio: patch.bio, verified: patch.verified ?? a.verified, cover: patch.cover }
              : a
          ),
        }),
        { toast: 'Đã lưu hồ sơ nghệ sĩ.', audit: { role, what: 'Cập nhật hồ sơ nghệ sĩ', target: patch.name } }
      );
    },
    [commit, data.artists, firestoreRepo, runRemote]
  );

  const saveCompany = useCallback(
    (companyId: string, patch: { name: string; rep: string; active: boolean }, role: RoleKey) => {
      if (firestoreRepo) {
        const existing = data.companies.find((c) => c.id === companyId);
        if (!existing) return;
        runRemote(
          firestoreRepo.saveCompany(
            { ...existing, ...patch },
            {
              role,
              what: 'Cập nhật nhà phát hành',
              target: patch.name,
              note: patch.active ? 'Hoạt động' : 'Tạm đình chỉ',
            }
          ),
          'Đã cập nhật nhà phát hành.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          companies: prev.companies.map((c) => (c.id === companyId ? { ...c, ...patch } : c)),
        }),
        {
          toast: 'Đã cập nhật nhà phát hành.',
          audit: {
            role,
            what: 'Cập nhật nhà phát hành',
            target: patch.name,
            note: patch.active ? 'Hoạt động' : 'Tạm đình chỉ',
          },
        }
      );
    },
    [commit, data.companies, firestoreRepo, runRemote]
  );

  const updateUserAccess = useCallback(
    (userId: string, patch: { locked: boolean; role: AdminRole; note: string }, auditWhat: string, role: RoleKey) => {
      const target = data.users.find((u) => u.id === userId);
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.updateUserAccess(userId, patch, {
            role,
            what: auditWhat,
            target: target?.name || userId,
            note: patch.note,
          }),
          'Đã cập nhật tài khoản.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          users: prev.users.map((u) => (u.id === userId ? { ...u, ...patch } : u)),
        }),
        {
          toast: 'Đã cập nhật tài khoản.',
          audit: { role, what: auditWhat, target: target?.name || userId, note: patch.note },
        }
      );
    },
    [commit, data.users, firestoreRepo, runRemote]
  );

  const changePassword = useCallback(
    (role: RoleKey) => {
      if (firestoreRepo) {
        showToast('Trong chế độ Firebase, vui lòng đổi mật khẩu qua Firebase Authentication.');
        return;
      }
      const p = currentProfile(role);
      commit((prev) => prev, {
        toast: 'Đã đổi mật khẩu thành công.',
        audit: { role, what: 'Đổi mật khẩu', target: p.name },
      });
    },
    [commit, currentProfile, firestoreRepo, showToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<UserSettings>, toastMsg = 'Đã lưu cài đặt.') => {
      if (firestoreRepo) {
        if (!activeUid) {
          showToast('Cần đăng nhập để lưu cài đặt.');
          return;
        }
        setData((prev) => ({ ...prev, userSettings: { ...prev.userSettings, ...patch } }));
        runRemote(firestoreRepo.updateUserSettings(activeUid, patch), toastMsg);
        return;
      }
      commit((prev) => ({ ...prev, userSettings: { ...prev.userSettings, ...patch } }), { toast: toastMsg });
    },
    [activeUid, commit, firestoreRepo, runRemote, showToast]
  );

  const updateAccountProfile = useCallback(
    (role: RoleKey, profile: AccountProfile) => {
      if (firestoreRepo) {
        if (!activeUid) {
          showToast('Cần đăng nhập để cập nhật hồ sơ.');
          return;
        }
        runRemote(
          firestoreRepo.saveUserDocPatch(activeUid, {
            ...(profile.name ? { display_name: profile.name } : {}),
            ...(profile.email ? { email: profile.email } : {}),
          }),
          'Đã cập nhật thông tin cá nhân.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          accountProfiles: { ...prev.accountProfiles, [role]: profile },
          artists:
            role === 'artist' && profile.name
              ? prev.artists.map((a, idx) => (idx === 0 ? { ...a, name: profile.name! } : a))
              : prev.artists,
        }),
        { toast: 'Đã cập nhật thông tin cá nhân.', audit: { role, what: 'Cập nhật hồ sơ', target: profile.name || ROLES[role].displayName } }
      );
    },
    [activeUid, commit, firestoreRepo, runRemote, showToast]
  );

  const toggleFavorite = useCallback(
    (trackId: string, role: RoleKey) => {
      const track = data.tracks.find((t) => t.id === trackId);
      const exists = data.favorites.includes(trackId);
      const nextFavs = exists ? data.favorites.filter((id) => id !== trackId) : [...data.favorites, trackId];

      if (firestoreRepo && firebaseServices) {
        if (!activeUid) {
          showToast('Cần đăng nhập để lưu yêu thích.');
          return;
        }
        runRemote(
          toggleFavoriteDoc(firebaseServices.db, activeUid, trackId, exists),
          exists ? 'Đã bỏ khỏi yêu thích.' : 'Đã thêm vào yêu thích.'
        );
        return;
      }

      commit(
        (prev) => ({ ...prev, favorites: nextFavs }),
        {
          toast: exists ? 'Đã bỏ khỏi yêu thích.' : 'Đã thêm vào yêu thích.',
          audit: { role, what: exists ? 'Bỏ thích bài hát' : 'Thích bài hát', target: track?.name || trackId },
        }
      );
    },
    [activeUid, data.favorites, data.tracks, commit, firebaseServices, firestoreRepo, runRemote, showToast]
  );

  const toggleFollowArtist = useCallback(
    (artistId: string, role?: RoleKey, ownArtistId?: string) => {
      if (!artistId) return;
      if (role) {
        const perm = checkPerm('SOCIAL_INTERACT', role, data.plans);
        if (!perm.ok) {
          showToast(perm.msg);
          return;
        }
        if (role === 'artist' && ownArtistId && artistId === ownArtistId) {
          showToast('Bạn không thể tự theo dõi chính mình.');
          return;
        }
      }
      if (!firestoreRepo || !activeUid) {
        showToast('Cần đăng nhập để theo dõi nghệ sĩ.');
        return;
      }
      const artist = data.artists.find((a) => a.id === artistId);
      const exists = (data.followingArtistIds ?? []).includes(artistId);
      runRemote(
        firestoreRepo.toggleFollowArtist(activeUid, artistId, exists),
        exists ? `Đã bỏ theo dõi ${artist?.name || 'nghệ sĩ'}.` : `Đã theo dõi ${artist?.name || 'nghệ sĩ'}.`
      );
    },
    [activeUid, data.artists, data.followingArtistIds, data.plans, firestoreRepo, runRemote, showToast]
  );

  const toggleFollowPublisher = useCallback(
    (publisherId: string, role?: RoleKey, ownPublisherId?: string) => {
      if (!publisherId) return;
      if (role) {
        const perm = checkPerm('SOCIAL_INTERACT', role, data.plans);
        if (!perm.ok) {
          showToast(perm.msg);
          return;
        }
        if (role === 'publisher' && ownPublisherId && publisherId === ownPublisherId) {
          showToast('Bạn không thể tự theo dõi đơn vị của mình.');
          return;
        }
      }
      if (!firestoreRepo || !activeUid) {
        showToast('Cần đăng nhập để theo dõi nhà phát hành.');
        return;
      }
      const pub = data.companies.find((c) => c.id === publisherId);
      const exists = (data.followingPublisherIds ?? []).includes(publisherId);
      runRemote(
        firestoreRepo.toggleFollowPublisher(activeUid, publisherId, exists),
        exists ? `Đã bỏ theo dõi ${pub?.name || 'nhà phát hành'}.` : `Đã theo dõi ${pub?.name || 'nhà phát hành'}.`
      );
    },
    [activeUid, data.companies, data.followingPublisherIds, data.plans, firestoreRepo, runRemote, showToast]
  );

  const toggleFollowUser = useCallback(
    (targetUid: string, targetName?: string, role?: RoleKey) => {
      if (!targetUid || targetUid === activeUid) return;
      if (role) {
        const perm = checkPerm('SOCIAL_INTERACT', role, data.plans);
        if (!perm.ok) {
          showToast(perm.msg);
          return;
        }
      }
      if (!firestoreRepo || !activeUid) {
        showToast('Cần đăng nhập để theo dõi người dùng.');
        return;
      }
      const exists = (data.followingUserIds ?? []).includes(targetUid);
      runRemote(
        firestoreRepo.toggleFollowUser(activeUid, targetUid, exists),
        exists ? `Đã bỏ theo dõi ${targetName || 'người dùng'}.` : `Đã theo dõi ${targetName || 'người dùng'}.`
      );
    },
    [activeUid, data.followingUserIds, data.plans, firestoreRepo, runRemote, showToast]
  );

  const createUserPlaylist = useCallback(
    (name: string, access: PlaylistAccess, role: RoleKey, songIds: string[] = []) => {
      const playlist = { id: 'up_' + Date.now(), name, access, songs: songIds };
      if (firestoreRepo) {
        if (!activeUid) {
          showToast('Cần đăng nhập để tạo playlist.');
          return;
        }
        const task = songIds.length
          ? firestoreRepo.saveUserPlaylistWithSongs(activeUid, playlist, { role, what: 'Tạo playlist AI', target: name })
          : firestoreRepo.saveUserPlaylist(activeUid, playlist, { role, what: 'Tạo playlist', target: name });
        runRemote(task, 'Đã tạo playlist.');
        return;
      }
      commit(
        (prev) => ({ ...prev, userPlaylists: [playlist, ...prev.userPlaylists] }),
        { toast: 'Đã tạo playlist.', audit: { role, what: songIds.length ? 'Tạo playlist AI' : 'Tạo playlist', target: name } }
      );
    },
    [activeUid, commit, firestoreRepo, runRemote, showToast]
  );

  const addSongToPlaylist = useCallback(
    (playlistId: string, songId: string, role: RoleKey) => {
      const playlist = data.userPlaylists.find((pl) => pl.id === playlistId);
      if (!playlist) return;
      if (playlist.songs.includes(songId)) {
        showToast(`Bài hát đã có trong "${playlist.name}".`);
        return;
      }
      const updated = { ...playlist, songs: [...playlist.songs, songId] };
      if (firestoreRepo) {
        if (!activeUid) {
          showToast('Cần đăng nhập để thêm bài vào playlist.');
          return;
        }
        runRemote(
          firestoreRepo.saveUserPlaylistWithSongs(activeUid, updated, {
            role,
            what: 'Thêm bài vào playlist',
            target: playlist.name,
          }),
          `Đã thêm vào playlist "${playlist.name}".`
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          userPlaylists: prev.userPlaylists.map((pl) => (pl.id === playlistId ? updated : pl)),
        }),
        {
          toast: `Đã thêm vào playlist "${playlist.name}".`,
          audit: { role, what: 'Thêm bài vào playlist', target: playlist.name },
        }
      );
    },
    [activeUid, commit, data.userPlaylists, firestoreRepo, runRemote, showToast]
  );

  const updateUserPlaylist = useCallback(
    (id: string, name: string, access: PlaylistAccess, role: RoleKey) => {
      if (firestoreRepo) {
        if (!activeUid) {
          showToast('Cần đăng nhập để sửa playlist.');
          return;
        }
        const existing = data.userPlaylists.find((pl) => pl.id === id);
        if (!existing) return;
        runRemote(
          firestoreRepo.saveUserPlaylist(
            activeUid,
            { ...existing, name, access },
            { role, what: 'Cập nhật playlist', target: name }
          ),
          'Đã lưu cài đặt playlist.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          userPlaylists: prev.userPlaylists.map((pl) => (pl.id === id ? { ...pl, name, access } : pl)),
        }),
        { toast: 'Đã lưu cài đặt playlist.', audit: { role, what: 'Cập nhật playlist', target: name } }
      );
    },
    [activeUid, commit, data.userPlaylists, firestoreRepo, runRemote, showToast]
  );

  const exportPersonalData = useCallback(
    (role: RoleKey) => {
      const p = currentProfile(role);
      const id = 'EX-' + Math.floor(100 + Math.random() * 899);
      const log = {
        id,
        uidHash: 'Ẩn danh · ' + (activeUid ? activeUid.slice(-4) : id.slice(-3)),
        playlists: data.userPlaylists.length,
        favorites: data.favorites.length,
        following: 3,
        at: Date.now(),
      };
      const payload = {
        exportId: id,
        profile: { displayName: p.name, role: ROLES[role].label },
        playlists: data.userPlaylists,
        favorites: data.favorites,
        exportedAt: new Date(log.at).toISOString(),
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `GrandSoniq-Data-${id}.json`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);

      if (firestoreRepo) {
        runRemote(
          firestoreRepo.logExport(log, { role, what: 'Xuất dữ liệu cá nhân', target: p.name }),
          'Đã tạo bản sao dữ liệu cá nhân.'
        );
        return;
      }
      commit((prev) => ({ ...prev, exports: [log, ...prev.exports] }), {
        toast: 'Đã tạo bản sao dữ liệu cá nhân.',
        audit: { role, what: 'Xuất dữ liệu cá nhân', target: p.name },
      });
    },
    [activeUid, currentProfile, data.favorites, data.userPlaylists, commit, firestoreRepo, runRemote]
  );

  const sendFeedback = useCallback(
    (kind: string, title: string, reason: string, role: RoleKey) => {
      const id = 'BC-' + Math.floor(300 + Math.random() * 699);
      const report = { id, kind, name: title, reason, status: 'open' as const };
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.submitReport(report, { role, what: 'Gửi phản hồi', target: title }),
          'Đã gửi phản hồi. Cảm ơn bạn!'
        );
        return;
      }
      commit(
        (prev) => ({ ...prev, reports: [report, ...prev.reports] }),
        { toast: 'Đã gửi phản hồi. Cảm ơn bạn!', audit: { role, what: 'Gửi phản hồi', target: title } }
      );
    },
    [commit, firestoreRepo, runRemote]
  );

  const createGenre = useCallback(
    (name: string, role: RoleKey) => {
      const gid = norm(name).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'genre_' + Date.now();
      if (data.genres.some((g) => g.id === gid)) {
        throw new Error('Thể loại này đã tồn tại.');
      }
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.createGenre({ id: gid, name }, { role, what: 'Thêm thể loại', target: name }),
          'Đã thêm thể loại.'
        );
        return;
      }
      commit((prev) => ({ ...prev, genres: [...prev.genres, { id: gid, name }] }), {
        toast: 'Đã thêm thể loại.',
        audit: { role, what: 'Thêm thể loại', target: name },
      });
    },
    [data.genres, commit, firestoreRepo, runRemote]
  );

  const deleteGenre = useCallback(
    (id: string, role: RoleKey): boolean => {
      const refCount = data.tracks.filter((t) => t.genreId === id).length;
      if (refCount > 0) {
        showToast(`Không thể xóa: còn ${refCount} bài hát thuộc thể loại này.`);
        return false;
      }
      const gName = data.genres.find((g) => g.id === id)?.name || id;
      if (firestoreRepo) {
        void firestoreRepo
          .deleteGenre(id, { role, what: 'Xóa thể loại', target: gName })
          .then((res) => {
            if (!res.deleted) {
              showToast('Không thể xóa: còn bài hát thuộc thể loại này trên Firestore.');
            } else {
              showToast('Đã xóa thể loại.');
            }
          })
          .catch((err) => showToast(describeFirestoreError(err)));
        return true;
      }
      commit((prev) => ({ ...prev, genres: prev.genres.filter((g) => g.id !== id) }), {
        toast: 'Đã xóa thể loại.',
        audit: { role, what: 'Xóa thể loại', target: gName },
      });
      return true;
    },
    [data.genres, data.tracks, commit, firestoreRepo, showToast]
  );

  const createRoom = useCallback(
    (name: string, songId: string, role: RoleKey) => {
      const song = data.tracks.find((t) => t.id === songId);
      const room: ListeningRoom = {
        id: 'rm_' + Date.now(),
        name,
        host: currentProfile(role).name,
        hostId: activeUid || 'GS-105',
        members: 1,
        maxMembers: 6,
        track: song?.name || '',
        isPlaying: true,
        active: true,
      };
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.createRoom(room, { role, what: 'Tạo phòng nghe', target: name }),
          'Đã tạo phòng nghe chung.'
        );
        return;
      }
      commit((prev) => ({ ...prev, rooms: [room, ...prev.rooms] }), {
        toast: 'Đã tạo phòng nghe chung.',
        audit: { role, what: 'Tạo phòng nghe', target: name },
      });
    },
    [activeUid, currentProfile, data.tracks, commit, firestoreRepo, runRemote]
  );

  const closeRoom = useCallback(
    (id: string, lockHost: boolean, role: RoleKey) => {
      const rm = data.rooms.find((r) => r.id === id);
      if (!rm) return;
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.closeRoom({
            roomId: id,
            hostId: rm.hostId,
            roomName: rm.name,
            lockHost,
            audit: {
              role,
              what: lockHost ? 'Đóng phòng & khóa chủ phòng' : 'Đóng phòng nghe',
              target: rm.name,
            },
          }),
          lockHost ? 'Đã đóng phòng và tạm khóa chủ phòng.' : 'Đã đóng phòng nghe chung.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          rooms: prev.rooms.map((r) => (r.id === id ? { ...r, active: false, isPlaying: false } : r)),
          users: lockHost
            ? prev.users.map((u) =>
                u.id === rm.hostId ? { ...u, locked: true, note: 'Vi phạm quy định phòng nghe ' + rm.name } : u
              )
            : prev.users,
        }),
        {
          toast: lockHost ? 'Đã đóng phòng và tạm khóa chủ phòng.' : 'Đã đóng phòng nghe chung.',
          audit: { role, what: lockHost ? 'Đóng phòng & khóa chủ phòng' : 'Đóng phòng nghe', target: rm.name },
        }
      );
    },
    [data.rooms, commit, firestoreRepo, runRemote]
  );

  const createBanner = useCallback(
    (title: string, subtitle: string, targetType: BannerTargetType, attachment: string, role: RoleKey) => {
      const banner: HomeBanner = {
        id: 'bn_' + Date.now(),
        title,
        subtitle,
        targetType,
        targetId: '',
        active: true,
        hasAttachment: !!attachment,
        attachmentName: attachment,
      };
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.createBanner(banner, { role, what: 'Tạo banner', target: title }),
          'Đã tạo banner.'
        );
        return;
      }
      commit((prev) => ({ ...prev, banners: [banner, ...prev.banners] }), {
        toast: 'Đã tạo banner.',
        audit: { role, what: 'Tạo banner', target: title },
      });
    },
    [commit, firestoreRepo, runRemote]
  );

  const toggleBanner = useCallback(
    (id: string, role: RoleKey) => {
      const b = data.banners.find((x) => x.id === id);
      if (!b) return;
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.updateBannerActive(id, !b.active, { role, what: 'Cập nhật banner', target: b.title }),
          'Đã cập nhật hiển thị banner.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          banners: prev.banners.map((x) => (x.id === id ? { ...x, active: !x.active } : x)),
        }),
        { toast: 'Đã cập nhật hiển thị banner.', audit: { role, what: 'Cập nhật banner', target: b.title } }
      );
    },
    [data.banners, commit, firestoreRepo, runRemote]
  );

  const deleteBanner = useCallback(
    (id: string, role: RoleKey) => {
      const b = data.banners.find((x) => x.id === id);
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.deleteBanner(id, { role, what: 'Xóa banner', target: b?.title || id }),
          'Đã xóa banner.'
        );
        return;
      }
      commit((prev) => ({ ...prev, banners: prev.banners.filter((x) => x.id !== id) }), {
        toast: 'Đã xóa banner.',
        audit: { role, what: 'Xóa banner', target: b?.title || id },
      });
    },
    [data.banners, commit, firestoreRepo, runRemote]
  );

  const submitArtistReport = useCallback(
    (songId: string, reason: string, role: RoleKey) => {
      const song = data.tracks.find((t) => t.id === songId);
      const rep = {
        id: 'YC-' + Math.floor(100 + Math.random() * 899),
        songId,
        songTitle: song?.name || '',
        publisherId: song?.publisher || 'p0',
        artistId: song?.artist || 'a0',
        reason,
        status: 'open' as const,
        reply: '',
        at: Date.now(),
      };
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.submitArtistReport(rep, { role, what: 'Gửi yêu cầu chỉnh sửa', target: rep.songTitle, note: reason }),
          'Đã gửi yêu cầu chỉnh sửa.'
        );
        return;
      }
      commit((prev) => ({ ...prev, artistReports: [rep, ...prev.artistReports] }), {
        toast: 'Đã gửi yêu cầu chỉnh sửa.',
        audit: { role, what: 'Gửi yêu cầu chỉnh sửa', target: rep.songTitle, note: reason },
      });
    },
    [data.tracks, commit, firestoreRepo, runRemote]
  );

  const resolveArtistReport = useCallback(
    (id: string, reply: string, role: RoleKey) => {
      const rep = data.artistReports.find((r) => r.id === id);
      if (!rep) return;
      if (firestoreRepo) {
        runRemote(
          firestoreRepo.resolveArtistReport(id, reply, {
            role,
            what: 'Phản hồi yêu cầu sửa',
            target: rep.songTitle,
            note: reply,
          }),
          'Đã phản hồi yêu cầu chỉnh sửa.'
        );
        return;
      }
      commit(
        (prev) => ({
          ...prev,
          artistReports: prev.artistReports.map((r) => (r.id === id ? { ...r, reply, status: 'resolved' } : r)),
        }),
        {
          toast: 'Đã phản hồi yêu cầu chỉnh sửa.',
          audit: { role, what: 'Phản hồi yêu cầu sửa', target: rep.songTitle, note: reply },
        }
      );
    },
    [data.artistReports, commit, firestoreRepo, runRemote]
  );

  const markNotificationsSeen = useCallback(() => {
    if (firestoreRepo) {
      setData((prev) => ({ ...prev, seen: Date.now() }));
      return;
    }
    commit((prev) => ({ ...prev, seen: Date.now() }));
  }, [commit, firestoreRepo]);

  const resetDemo = useCallback(() => {
    if (firestoreRepo) {
      showToast('Không hỗ trợ đặt lại dữ liệu trực tiếp trên Cloud Firestore.');
      return;
    }
    const fresh = repository.reset();
    setData(fresh);
    showToast('Đã đặt lại dữ liệu demo mặc định.');
  }, [firestoreRepo, repository, showToast]);

  const value = useMemo<DemoStoreContextValue>(
    () => ({
      data,
      firestoreRepo,
      activeUid,
      mediaURLs,
      toastMessage,
      showToast,
      artistName,
      companyName,
      visibleLists,
      publishedSongs,
      currentProfile,
      effectiveQualityLabel,
      saveFiles,
      saveTrack,
      recordPlay,
      reviewTrack,
      resolveReport,
      saveEditorialList,
      updateSpotlight,
      reorderEditorialLists,
      reorderRanking,
      addToRanking,
      removeFromRanking,
      updatePlanTier,
      saveArtistProfile,
      saveCompany,
      updateUserAccess,
      changePassword,
      updateSettings,
      updateAccountProfile,
      toggleFavorite,
      toggleFollowArtist,
      toggleFollowPublisher,
      toggleFollowUser,
      createUserPlaylist,
      addSongToPlaylist,
      updateUserPlaylist,
      exportPersonalData,
      sendFeedback,
      createGenre,
      deleteGenre,
      createRoom,
      closeRoom,
      createBanner,
      toggleBanner,
      deleteBanner,
      submitArtistReport,
      resolveArtistReport,
      markNotificationsSeen,
      resetDemo,
    }),
    [
      data,
      firestoreRepo,
      activeUid,
      mediaURLs,
      toastMessage,
      showToast,
      artistName,
      companyName,
      visibleLists,
      publishedSongs,
      currentProfile,
      effectiveQualityLabel,
      saveFiles,
      saveTrack,
      recordPlay,
      reviewTrack,
      resolveReport,
      saveEditorialList,
      updateSpotlight,
      reorderEditorialLists,
      reorderRanking,
      addToRanking,
      removeFromRanking,
      updatePlanTier,
      saveArtistProfile,
      saveCompany,
      updateUserAccess,
      changePassword,
      updateSettings,
      updateAccountProfile,
      toggleFavorite,
      toggleFollowArtist,
      toggleFollowPublisher,
      toggleFollowUser,
      createUserPlaylist,
      addSongToPlaylist,
      updateUserPlaylist,
      exportPersonalData,
      sendFeedback,
      createGenre,
      deleteGenre,
      createRoom,
      closeRoom,
      createBanner,
      toggleBanner,
      deleteBanner,
      submitArtistReport,
      resolveArtistReport,
      markNotificationsSeen,
      resetDemo,
    ]
  );

  return <DemoStoreContext.Provider value={value}>{children}</DemoStoreContext.Provider>;
}
