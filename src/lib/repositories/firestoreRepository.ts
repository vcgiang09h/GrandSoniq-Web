import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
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
  type DocumentData,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore';
import { type FirebaseStorage } from 'firebase/storage';
import { ROLES } from '@/auth/permissions';
import { uploadFileToCloudinary } from '@/lib/cloudinary';
import { createCommunityRepositoryMethods } from '@/lib/repositories/communityRepository';
import {
  COLLECTIONS,
  DISCOVERY_DOC_ID,
  artistConverter,
  artistReportConverter,
  auditEntryConverter,
  buildTierPolicyDocs,
  companyConverter,
  editorialListConverter,
  exportLogConverter,
  genreConverter,
  homeBannerConverter,
  isPublicPublisherPlaylist,
  isRealImageUrl,
  listeningRoomConverter,
  mapAlbumDoc,
  mapPlaylistDoc,
  mapSongDoc,
  orderConverter,
  parseAudioTierDoc,
  reportConverter,
  resolveTierPlansFromDocs,
  subscriptionConverter,
  trackConverter,
  userConverter,
} from '@/lib/repositories/converters';
import type {
  AuditMeta,
  CloseRoomPayload,
  DiscoveryConfig,
  FirestoreSyncPort,
  MediaUploadResult,
  ReportResolutionPayload,
  RepositoryStateListener,
  SubscribeOptions,
  TrackReviewPayload,
} from '@/lib/repositories/StoreRepository';
import type {
  AdminRole,
  Artist,
  ArtistReport,
  AuditEntry,
  Company,
  EditorialList,
  ExportLog,
  Genre,
  HomeBanner,
  ListeningRoom,
  OrderRecord,
  ReportRecord,
  SubscriptionRecord,
  Track,
  UserPlaylist,
  UserRecord,
  UserSettings,
} from '@/lib/types';

function makeAuditPayload(audit: AuditMeta, fallbackUid = ''): DocumentData {
  return {
    actor_uid: audit.actorUid || fallbackUid,
    actor_name: ROLES[audit.role].displayName,
    action: audit.what,
    target_name: audit.target,
    note: audit.note ?? '',
    created_at: serverTimestamp(),
  };
}

/**
 * Triển khai Cloud Firestore tuân thủ 100% `firestore.rules` chính thức của project `grandsoniq`:
 * - Mọi thao tác ghi chỉ dùng `snake_case` (không ghi key trong `bannedCamelCaseKeys`).
 * - Mọi query đọc đều kèm bộ lọc `where(...)` đúng phạm vi quyền (vì rules không tự lọc).
 */
export function createFirestoreRepository(
  db: Firestore,
  _storage: FirebaseStorage,
  getCurrentUid: () => string = () => ''
): FirestoreSyncPort {
  void _storage;
  const resolveActorUid = (audit?: AuditMeta): string => audit?.actorUid || getCurrentUid();
  const reportError = (listener: RepositoryStateListener, scope: string) => (err: Error) => {
    console.warn(`[Firestore] Lỗi đọc "${scope}":`, err);
    listener.onError?.(err);
  };

  const trackCollectionFor = (kind: Track['kind']) =>
    kind === 'Album' ? COLLECTIONS.albums : COLLECTIONS.songs;

  return {
    subscribe(listener: RepositoryStateListener, options: SubscribeOptions = {}): () => void {
      const { uid, role, artistId, publisherId } = options;
      const isStaffMod = role === 'editor' || role === 'admin';
      const unsubs: Unsubscribe[] = [];

      // 1. Songs + Albums + 3NF joins (`song_artists`, `song_audio_tiers`) -> unified `tracks` state
      const songMap = new Map<string, Track>();
      const albumMap = new Map<string, Track>();
      const artistLinksBySong = new Map<
        string,
        Array<{ artistId: string; role: 'main' | 'featured' | 'composer' | 'producer'; position: number }>
      >();
      const artistObjMap = new Map<string, Artist>();
      const publisherObjMap = new Map<string, Company>();
      const audioBySong = new Map<
        string,
        {
          url: string;
          tiers: { normal: boolean; high: boolean; lossless: boolean };
          urls: { normal?: string; high?: string; lossless?: string };
        }
      >();
      const genreNameById = new Map<string, string>();
      const emitAllTracks = () => {
        const merged = new Map<string, Track>();
        for (const [id, s] of songMap.entries()) {
          const links = [...(artistLinksBySong.get(id) ?? [])].sort((a, b) => a.position - b.position);
          const displayLinks = links.filter((l) => l.role === 'main' || l.role === 'featured');
          const primaryLink = displayLinks.find((l) => l.role === 'main') ?? displayLinks[0] ?? links[0];
          const primaryArtistId = s.artist || primaryLink?.artistId || '';
          const primaryArtist = artistObjMap.get(primaryArtistId);
          const pubObj = s.publisher ? publisherObjMap.get(s.publisher) : undefined;
          const displayArtistNames = displayLinks
            .map((l) => artistObjMap.get(l.artistId)?.name)
            .filter((n): n is string => Boolean(n))
            .join(', ');
          const audioInfo = audioBySong.get(id);
          const resolvedGenre = s.genreId ? genreNameById.get(s.genreId) || s.genre : s.genre;
          // Fallback cover order: song.cover_url -> artist.avatar_url -> publisher.logo_url
          const resolvedCover =
            s.cover ||
            (primaryArtist?.cover && isRealImageUrl(primaryArtist.cover) ? primaryArtist.cover : null) ||
            (pubObj?.logoUrl && isRealImageUrl(pubObj.logoUrl) ? pubObj.logoUrl : null);
          merged.set(id, {
            ...s,
            artist: primaryArtistId,
            artistName: displayArtistNames || s.artistName || primaryArtist?.name,
            publisherName: s.publisher ? (pubObj?.name || s.publisherName) : undefined,
            cover: resolvedCover,
            credits: links.length ? links : s.credits,
            audio: s.audio || audioInfo?.url,
            audioTiers: audioInfo?.tiers ?? s.audioTiers,
            audioUrls: audioInfo?.urls ?? s.audioUrls,
            genre: resolvedGenre,
          });
        }
        for (const [id, a] of albumMap.entries()) {
          const pubObj = a.publisher ? publisherObjMap.get(a.publisher) : undefined;
          merged.set(id, {
            ...a,
            publisherName: a.publisher ? (pubObj?.name || a.publisherName) : undefined,
          });
        }
        listener.onPatch({ tracks: Array.from(merged.values()) });
      };

      // Public 3NF join tables (`allow read: if true` in firestore.rules)
      unsubs.push(
        onSnapshot(
          collection(db, COLLECTIONS.songArtists),
          (snap) => {
            artistLinksBySong.clear();
            for (const d of snap.docs) {
              const raw = d.data() as Record<string, unknown>;
              const songId = typeof raw.song_id === 'string' ? raw.song_id : '';
              const artistId = typeof raw.artist_id === 'string' ? raw.artist_id : '';
              if (!songId || !artistId) continue;
              const rawRole = String(raw.artist_role ?? raw.role ?? 'main').toLowerCase();
              const roleVal: 'main' | 'featured' | 'composer' | 'producer' =
                rawRole === 'featured'
                  ? 'featured'
                  : rawRole === 'composer'
                    ? 'composer'
                    : rawRole === 'producer'
                      ? 'producer'
                      : 'main';
              const pos = Number(raw.position ?? 0) || 0;
              const list = artistLinksBySong.get(songId) ?? [];
              list.push({ artistId, role: roleVal, position: pos });
              artistLinksBySong.set(songId, list);
            }
            emitAllTracks();
          },
          reportError(listener, COLLECTIONS.songArtists)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, COLLECTIONS.songAudioTiers),
          (snap) => {
            audioBySong.clear();
            for (const d of snap.docs) {
              const parsed = parseAudioTierDoc(d.id, d.data() as Record<string, unknown>);
              const current = audioBySong.get(parsed.songId) ?? {
                url: '',
                tiers: { normal: false, high: false, lossless: false },
                urls: {},
              };
              if (parsed.normal) {
                current.tiers.normal = true;
                current.urls.normal = parsed.normal;
              }
              if (parsed.high) {
                current.tiers.high = true;
                current.urls.high = parsed.high;
              }
              if (parsed.lossless) {
                current.tiers.lossless = true;
                current.urls.lossless = parsed.lossless;
              }
              current.url = current.urls.high || current.urls.normal || current.urls.lossless || '';
              if (current.url) {
                audioBySong.set(parsed.songId, current);
              }
            }
            emitAllTracks();
          },
          reportError(listener, COLLECTIONS.songAudioTiers)
        )
      );

      if (isStaffMod) {
        unsubs.push(
          onSnapshot(
            collection(db, COLLECTIONS.songs),
            (snap) => {
              songMap.clear();
              for (const d of snap.docs) songMap.set(d.id, mapSongDoc(d.id, d.data() as Record<string, unknown>));
              emitAllTracks();
            },
            reportError(listener, COLLECTIONS.songs)
          )
        );
        unsubs.push(
          onSnapshot(
            collection(db, COLLECTIONS.albums),
            (snap) => {
              albumMap.clear();
              for (const d of snap.docs) albumMap.set(d.id, mapAlbumDoc(d.id, d.data() as Record<string, unknown>));
              emitAllTracks();
            },
            reportError(listener, COLLECTIONS.albums)
          )
        );
      } else {
        // Approved songs & albums (khớp `allow list: if resource.data.moderation_status == 'approved' || ...`)
        unsubs.push(
          onSnapshot(
            query(collection(db, COLLECTIONS.songs), where('moderation_status', '==', 'approved')),
            (snap) => {
              for (const [id, t] of songMap.entries()) {
                if (t.status === 'approved') songMap.delete(id);
              }
              for (const d of snap.docs) songMap.set(d.id, mapSongDoc(d.id, d.data() as Record<string, unknown>));
              emitAllTracks();
            },
            reportError(listener, `${COLLECTIONS.songs}(approved)`)
          )
        );
        unsubs.push(
          onSnapshot(
            query(collection(db, COLLECTIONS.albums), where('moderation_status', '==', 'approved')),
            (snap) => {
              for (const [id, t] of albumMap.entries()) {
                if (t.status === 'approved') albumMap.delete(id);
              }
              for (const d of snap.docs) albumMap.set(d.id, mapAlbumDoc(d.id, d.data() as Record<string, unknown>));
              emitAllTracks();
            },
            reportError(listener, `${COLLECTIONS.albums}(approved)`)
          )
        );

        // Bản nháp / chờ duyệt của Artist hoặc Publisher
        if (role === 'artist' && artistId) {
          unsubs.push(
            onSnapshot(
              query(collection(db, COLLECTIONS.songs), where('artist_id', '==', artistId)),
              (snap) => {
                for (const d of snap.docs) songMap.set(d.id, mapSongDoc(d.id, d.data() as Record<string, unknown>));
                emitAllTracks();
              },
              reportError(listener, `${COLLECTIONS.songs}(artist:${artistId})`)
            )
          );
          unsubs.push(
            onSnapshot(
              query(collection(db, COLLECTIONS.albums), where('artist_id', '==', artistId)),
              (snap) => {
                for (const d of snap.docs) albumMap.set(d.id, mapAlbumDoc(d.id, d.data() as Record<string, unknown>));
                emitAllTracks();
              },
              reportError(listener, `${COLLECTIONS.albums}(artist:${artistId})`)
            )
          );
        } else if (role === 'publisher' && publisherId) {
          unsubs.push(
            onSnapshot(
              query(collection(db, COLLECTIONS.songs), where('publisher_id', '==', publisherId)),
              (snap) => {
                for (const d of snap.docs) songMap.set(d.id, mapSongDoc(d.id, d.data() as Record<string, unknown>));
                emitAllTracks();
              },
              reportError(listener, `${COLLECTIONS.songs}(publisher:${publisherId})`)
            )
          );
          unsubs.push(
            onSnapshot(
              query(collection(db, COLLECTIONS.albums), where('publisher_id', '==', publisherId)),
              (snap) => {
                for (const d of snap.docs) albumMap.set(d.id, mapAlbumDoc(d.id, d.data() as Record<string, unknown>));
                emitAllTracks();
              },
              reportError(listener, `${COLLECTIONS.albums}(publisher:${publisherId})`)
            )
          );
        }
      }

      // 2. Public catalogs (`artists`, `genres`, `publishers`)
      unsubs.push(
        onSnapshot(
          collection(db, COLLECTIONS.artists).withConverter(artistConverter),
          (snap) => {
            const artists = snap.docs.map((d) => d.data());
            artistObjMap.clear();
            for (const a of artists) artistObjMap.set(a.id, a);
            listener.onPatch({ artists });
            emitAllTracks();
          },
          reportError(listener, COLLECTIONS.artists)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, COLLECTIONS.genres).withConverter(genreConverter),
          (snap) => {
            const genres = snap.docs.map((d) => d.data());
            genreNameById.clear();
            for (const g of genres) genreNameById.set(g.id, g.name);
            listener.onPatch({ genres });
            emitAllTracks();
          },
          reportError(listener, COLLECTIONS.genres)
        )
      );

      // 3. Playlists + 3NF join `playlist_songs` (chỉ đưa playlist publisher/hệ thống vào `lists`; playlist cá nhân của user vào `userPlaylists`)
      const rawPublicPlaylistDocs = new Map<string, ReturnType<typeof mapPlaylistDoc>>();
      const ownPlaylists = new Map<string, UserPlaylist>();
      const songsByPlaylist = new Map<string, Array<{ songId: string; position: number }>>();
      const playlistSongUnsubs = new Map<string, Unsubscribe>();
      let activePlaylistSongIdsKey = '';

      const emitPlaylists = () => {
        const companies = Array.from(publisherObjMap.values());
        const withSongs = (list: EditorialList): EditorialList => {
          const linked = songsByPlaylist.get(list.id);
          if (!linked?.length) return list;
          return {
            ...list,
            songs: [...linked].sort((a, b) => a.position - b.position).map((x) => x.songId),
          };
        };
        const withPersonalSongs = (list: UserPlaylist): UserPlaylist => {
          const linked = songsByPlaylist.get(list.id);
          if (!linked?.length) return list;
          return {
            ...list,
            songs: [...linked].sort((a, b) => a.position - b.position).map((x) => x.songId),
          };
        };
        const curatedLists = Array.from(rawPublicPlaylistDocs.values())
          .filter((mapped) =>
            isPublicPublisherPlaylist(mapped.editorial, companies, { includeDisabled: isStaffMod })
          )
          .map((mapped) => withSongs(mapped.editorial));
        listener.onPatch({
          lists: curatedLists,
          ...(uid ? { userPlaylists: Array.from(ownPlaylists.values()).map(withPersonalSongs) } : {}),
        });
      };

      // Truy vấn `playlist_songs` theo từng nhóm playlist đọc được (`where('playlist_id', 'in', ...)`)
      // để tuân thủ `allow read: if mayReadList(...)` trong `firestore.rules` (tránh bị `permission-denied` do doc private).
      const syncPlaylistSongSubs = () => {
        const companies = Array.from(publisherObjMap.values());
        const readableIds = new Set<string>();
        for (const [pid, mapped] of rawPublicPlaylistDocs.entries()) {
          if (isPublicPublisherPlaylist(mapped.editorial, companies, { includeDisabled: isStaffMod })) {
            readableIds.add(pid);
          }
        }
        for (const pid of ownPlaylists.keys()) {
          readableIds.add(pid);
        }

        const sortedIds = Array.from(readableIds).sort();
        const nextKey = sortedIds.join('|');
        if (nextKey === activePlaylistSongIdsKey) return;
        activePlaylistSongIdsKey = nextKey;

        for (const unsub of playlistSongUnsubs.values()) unsub();
        playlistSongUnsubs.clear();

        const validSet = new Set(sortedIds);
        for (const pid of Array.from(songsByPlaylist.keys())) {
          if (!validSet.has(pid)) songsByPlaylist.delete(pid);
        }
        if (!sortedIds.length) return;

        const CHUNK_SIZE = 30;
        for (let i = 0; i < sortedIds.length; i += CHUNK_SIZE) {
          const chunk = sortedIds.slice(i, i + CHUNK_SIZE);
          const chunkKey = chunk.join('|');
          const chunkSet = new Set(chunk);
          const q =
            chunk.length === 1
              ? query(collection(db, COLLECTIONS.playlistSongs), where('playlist_id', '==', chunk[0]))
              : query(collection(db, COLLECTIONS.playlistSongs), where('playlist_id', 'in', chunk));
          const unsub = onSnapshot(
            q,
            (snap) => {
              for (const pid of chunkSet) {
                songsByPlaylist.delete(pid);
              }
              for (const d of snap.docs) {
                const raw = d.data() as Record<string, unknown>;
                const pid = typeof raw.playlist_id === 'string' ? raw.playlist_id : '';
                const sid = typeof raw.song_id === 'string' ? raw.song_id : '';
                if (!pid || !sid) continue;
                const arr = songsByPlaylist.get(pid) ?? [];
                arr.push({ songId: sid, position: Number(raw.position ?? arr.length + 1) || 0 });
                songsByPlaylist.set(pid, arr);
              }
              emitPlaylists();
            },
            reportError(listener, `${COLLECTIONS.playlistSongs}(${chunk.length})`)
          );
          playlistSongUnsubs.set(chunkKey, unsub);
        }
      };

      const refreshPlaylistsAndSongs = () => {
        emitPlaylists();
        syncPlaylistSongSubs();
      };

      unsubs.push(
        onSnapshot(
          collection(db, COLLECTIONS.publishers).withConverter(companyConverter),
          (snap) => {
            const companies = snap.docs.map((d) => d.data());
            publisherObjMap.clear();
            for (const c of companies) publisherObjMap.set(c.id, c);
            listener.onPatch({ companies });
            emitAllTracks();
            refreshPlaylistsAndSongs();
          },
          reportError(listener, COLLECTIONS.publishers)
        )
      );

      unsubs.push(
        onSnapshot(
          isStaffMod
            ? collection(db, COLLECTIONS.playlists)
            : query(collection(db, COLLECTIONS.playlists), where('is_public', '==', true)),
          (snap) => {
            rawPublicPlaylistDocs.clear();
            for (const d of snap.docs) {
              const mapped = mapPlaylistDoc(d.id, d.data() as Record<string, unknown>);
              rawPublicPlaylistDocs.set(d.id, mapped);
              if (uid && mapped.ownerId === uid) {
                ownPlaylists.set(d.id, mapped.personal);
              }
            }
            refreshPlaylistsAndSongs();
          },
          reportError(listener, COLLECTIONS.playlists)
        )
      );

      if (uid) {
        unsubs.push(
          onSnapshot(
            query(collection(db, COLLECTIONS.playlists), where('owner_id', '==', uid)),
            (snap) => {
              ownPlaylists.clear();
              for (const d of snap.docs) {
                const mapped = mapPlaylistDoc(d.id, d.data() as Record<string, unknown>);
                ownPlaylists.set(d.id, mapped.personal);
              }
              refreshPlaylistsAndSongs();
            },
            reportError(listener, `${COLLECTIONS.playlists}(owner)`)
          )
        );
      }

      // 4. Home Banners (`home_banners`: lọc `is_active == true` cho non-editor/admin)
      unsubs.push(
        onSnapshot(
          isStaffMod
            ? collection(db, COLLECTIONS.homeBanners).withConverter(homeBannerConverter)
            : query(
                collection(db, COLLECTIONS.homeBanners).withConverter(homeBannerConverter),
                where('is_active', '==', true)
              ),
          (snap) => {
            listener.onPatch({ banners: snap.docs.map((d) => d.data()) });
          },
          reportError(listener, COLLECTIONS.homeBanners)
        )
      );

      // 5. Listening Rooms (`listening_rooms`: chỉ user đăng nhập mới đọc được)
      if (uid) {
        unsubs.push(
          onSnapshot(
            collection(db, COLLECTIONS.listeningRooms).withConverter(listeningRoomConverter),
            (snap) => {
              listener.onPatch({ rooms: snap.docs.map((d) => d.data()) });
            },
            reportError(listener, COLLECTIONS.listeningRooms)
          )
        );
      }

      // 6. Tier Policies (`tier_policies`: `free`, `premium`, hỗ trợ fallback `guest` nếu có)
      unsubs.push(
        onSnapshot(
          collection(db, COLLECTIONS.tierPolicies),
          (snap) => {
            const mappedDocs = snap.docs.map((d) => ({
              id: d.id,
              data: d.data() as Record<string, unknown>,
            }));
            listener.onPatch({ plans: resolveTierPlansFromDocs(mappedDocs) });
          },
          () => {
            // Optional fallback
          }
        )
      );

      // 7. Feedback Reports (`feedback_reports`)
      if (uid) {
        const reportsQuery = isStaffMod
          ? collection(db, COLLECTIONS.reports)
          : role === 'publisher' && publisherId
            ? query(collection(db, COLLECTIONS.reports), where('publisher_id', '==', publisherId))
            : query(collection(db, COLLECTIONS.reports), where('user_id', '==', uid));

        unsubs.push(
          onSnapshot(
            reportsQuery.withConverter(reportConverter),
            (snap) => {
              listener.onPatch({ reports: snap.docs.map((d) => d.data()) });
            },
            reportError(listener, COLLECTIONS.reports)
          )
        );

        unsubs.push(
          onSnapshot(
            reportsQuery.withConverter(artistReportConverter),
            (snap) => {
              const onlySongIssues = snap.docs.map((d) => d.data()).filter((r) => Boolean(r.songId));
              listener.onPatch({ artistReports: onlySongIssues });
            },
            () => {
              // Handled above
            }
          )
        );
      }

      // 8. Personal favorites (`user_favorite_songs`) & settings (`user_settings/{uid}`)
      if (uid) {
        unsubs.push(
          onSnapshot(
            query(collection(db, COLLECTIONS.userFavorites), where('user_id', '==', uid)),
            (snap) => {
              const ids = snap.docs
                .map((d) => {
                  const raw = d.data() as Record<string, unknown>;
                  return typeof raw.song_id === 'string' ? raw.song_id : d.id.split('__')[1] ?? '';
                })
                .filter(Boolean);
              listener.onPatch({ favorites: ids });
            },
            () => {
              // Safe fallback
            }
          )
        );

        unsubs.push(
          onSnapshot(
            doc(db, COLLECTIONS.userSettings, uid),
            (snap) => {
              if (!snap.exists()) return;
              const raw = snap.data() as Record<string, unknown>;
              const patch: Partial<UserSettings> = {};
              if (raw.audio_quality === 'normal' || raw.audio_quality === 'high' || raw.audio_quality === 'lossless') {
                patch.streamQuality = raw.audio_quality;
              }
              if (typeof raw.wifi_only_download === 'boolean') patch.wifiOnly = raw.wifi_only_download;
              if (typeof raw.data_saver === 'boolean') patch.dataSaver = raw.data_saver;
              if (raw.language_code === 'vi' || raw.language_code === 'en') patch.lang = raw.language_code;
              if (Object.keys(patch).length > 0) {
                listener.onPatch({ userSettings: patch as UserSettings });
              }
            },
            () => {
              // Safe fallback
            }
          )
        );
      }

      return () => {
        for (const unsub of playlistSongUnsubs.values()) unsub();
        playlistSongUnsubs.clear();
        for (const unsub of unsubs) unsub();
      };
    },

    async fetchPagedAudit(limitCount = 50): Promise<AuditEntry[]> {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.auditLogs).withConverter(auditEntryConverter), limit(limitCount))
      );
      return snap.docs.map((d) => d.data()).sort((a, b) => b.at - a.at);
    },

    async fetchPagedOrders(limitCount = 50): Promise<OrderRecord[]> {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.orders).withConverter(orderConverter), limit(limitCount))
      );
      return snap.docs.map((d) => d.data()).sort((a, b) => b.created - a.created);
    },

    async fetchPagedSubscriptions(limitCount = 50): Promise<SubscriptionRecord[]> {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.subscriptions).withConverter(subscriptionConverter), limit(limitCount))
      );
      return snap.docs.map((d) => d.data()).sort((a, b) => b.endDate - a.endDate);
    },

    async fetchPagedExports(limitCount = 50): Promise<ExportLog[]> {
      const snap = await getDocs(
        query(collection(db, COLLECTIONS.exportLogs).withConverter(exportLogConverter), limit(limitCount))
      );
      return snap.docs.map((d) => d.data()).sort((a, b) => b.at - a.at);
    },

    async uploadMedia(files: Array<[string, File]>, folder?: string): Promise<MediaUploadResult[]> {
      const results: MediaUploadResult[] = [];
      for (const [key, file] of files) {
        const url = await uploadFileToCloudinary(file, folder);
        results.push({ key, url });
      }
      return results;
    },

    async saveTrack(track: Track, isNew: boolean, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      const colName = trackCollectionFor(track.kind);
      const actor = resolveActorUid(audit);
      const trackRef = doc(db, colName, track.id);

      if (isNew) {
        const isStaffMod = audit.role === 'editor' || audit.role === 'admin';
        const safeStatus =
          !isStaffMod && track.status !== 'draft' && track.status !== 'pending'
            ? 'pending'
            : track.status;
        const docPayload = trackConverter.toFirestore({
          ...track,
          status: safeStatus,
          submittedByUid: track.submittedByUid || actor || undefined,
        });
        batch.set(trackRef, docPayload, { merge: true });
      } else {
        // Khi update, chỉ ghi các field được phép sửa để tuân thủ `firestore.rules`
        const isStaffMod = audit.role === 'editor' || audit.role === 'admin';
        const patch: DocumentData = {
          title: track.name,
          genre: track.genre,
          genre_id: track.genreId ?? '',
          cover_url: track.cover ?? '',
          is_premium: Boolean(track.isPremium),
        };
        if (track.kind === 'Album') {
          patch.song_ids = [...track.songs];
        } else {
          if (track.duration && track.duration > 0) {
            patch.duration_ms = Math.round(track.duration * 1000);
          }
          patch.short_video_url = track.canvasUrl ?? '';
          patch.mv_url = track.mvUrl ?? '';
          patch.lyrics = track.lyrics ?? '';
        }
        if (isStaffMod) {
          patch.moderation_status = track.status;
          patch.artist_id = track.artist;
          patch.publisher_id = track.publisher;
        }
        batch.update(trackRef, patch);
      }

      if (track.kind === 'Bài hát') {
        if (track.artist && isNew) {
          batch.set(
            doc(db, COLLECTIONS.songArtists, `${track.id}__${track.artist}`),
            {
              song_id: track.id,
              artist_id: track.artist,
              artist_role: 'main',
              position: 0,
            },
            { merge: true }
          );
        }

        // Đồng bộ chính xác 3 mức chất lượng (`song_audio_tiers/{id}__{normal|high|lossless}`) giống helpers.js của Android
        const tierMeta: Array<{ key: 'normal' | 'high' | 'lossless'; bitrate: number }> = [
          { key: 'normal', bitrate: 128 },
          { key: 'high', bitrate: 320 },
          { key: 'lossless', bitrate: 1411 },
        ];
        const tierUrls = track.audioUrls ?? {};
        let wroteAnyTier = false;
        for (const { key, bitrate } of tierMeta) {
          const url = tierUrls[key]?.trim();
          const tierRef = doc(db, COLLECTIONS.songAudioTiers, `${track.id}__${key}`);
          if (!url) {
            if (!isNew) {
              batch.delete(tierRef);
            }
            continue;
          }
          wroteAnyTier = true;
          batch.set(
            tierRef,
            {
              song_id: track.id,
              quality_tier: key,
              audio_url: url,
              bitrate_kbps: bitrate,
              requires_premium: key === 'lossless' || Boolean(track.isPremium),
            },
            { merge: true }
          );
        }
        if (!wroteAnyTier && track.audio) {
          const isLossless = /\.(flac|wav)(?:$|[?#])/i.test(track.audio);
          const fallbackTier = isLossless ? 'lossless' : 'high';
          batch.set(
            doc(db, COLLECTIONS.songAudioTiers, `${track.id}__${fallbackTier}`),
            {
              song_id: track.id,
              quality_tier: fallbackTier,
              audio_url: track.audio,
              bitrate_kbps: isLossless ? 1411 : 320,
              requires_premium: isLossless || Boolean(track.isPremium),
            },
            { merge: true }
          );
        }
      }

      if (actor) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, actor));
      }
      await batch.commit();
    },

    async incrementPlayCount(songId: string): Promise<void> {
      await updateDoc(doc(db, COLLECTIONS.songs, songId), {
        play_count: increment(1),
      });
    },

    async reviewTrack(payload: TrackReviewPayload): Promise<void> {
      const nextStatus = payload.decision === 'approve' ? 'approved' : payload.decision === 'reject' ? 'rejected' : 'removed';
      if (payload.decision !== 'approve' && !payload.note.trim()) {
        throw new Error('Bắt buộc nhập lý do (review_note) khi từ chối hoặc gỡ nội dung.');
      }

      await runTransaction(db, async (tx) => {
        const songRef = doc(db, COLLECTIONS.songs, payload.trackId);
        const albumRef = doc(db, COLLECTIONS.albums, payload.trackId);
        const [songSnap, albumSnap] = await Promise.all([tx.get(songRef), tx.get(albumRef)]);

        const isAlbum = albumSnap.exists();
        const targetRef = isAlbum ? albumRef : songSnap.exists() ? songRef : doc(db, COLLECTIONS.tracks, payload.trackId);
        const targetData = (isAlbum ? albumSnap.data() : songSnap.data()) as Record<string, unknown> | undefined;

        tx.update(targetRef, {
          moderation_status: nextStatus,
          review_note: payload.note,
          reviewed_by: payload.reviewerName,
          reviewed_at: serverTimestamp(),
        });

        const childIds = Array.isArray(targetData?.song_ids) ? (targetData.song_ids as string[]) : [];
        // 2. Also handle songs with `album_id` + `song_audio_tiers` compatibility on submit
        if (payload.decision === 'approve' && isAlbum && childIds.length > 0) {
          for (const childId of childIds) {
            const cRef = doc(db, COLLECTIONS.songs, childId);
            const cSnap = await tx.get(cRef);
            const cData = cSnap.data() as Record<string, unknown> | undefined;
            if (cSnap.exists() && cData?.moderation_status === 'pending') {
              tx.update(cRef, {
                moderation_status: 'approved',
                reviewed_by: payload.reviewerName,
                reviewed_at: serverTimestamp(),
              });
            }
          }
        }

        if (resolveActorUid(payload.audit)) {
          tx.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(payload.audit, resolveActorUid(payload.audit)));
        }
      });
    },

    async resolveReport(payload: ReportResolutionPayload): Promise<void> {
      await runTransaction(db, async (tx) => {
        const reportRef = doc(db, COLLECTIONS.reports, payload.reportId);
        const songRef = payload.result === 'resolved' && payload.targetId ? doc(db, COLLECTIONS.songs, payload.targetId) : null;
        const albumRef = payload.result === 'resolved' && payload.targetId ? doc(db, COLLECTIONS.albums, payload.targetId) : null;
        const listRef = payload.result === 'resolved' && payload.targetId ? doc(db, COLLECTIONS.playlists, payload.targetId) : null;

        const [songSnap, albumSnap, listSnap] = await Promise.all([
          songRef ? tx.get(songRef) : Promise.resolve(null),
          albumRef ? tx.get(albumRef) : Promise.resolve(null),
          listRef ? tx.get(listRef) : Promise.resolve(null),
        ]);

        tx.update(reportRef, {
          status: payload.result,
          resolution_note: payload.note,
          updated_at: serverTimestamp(),
        });

        if (songRef && songSnap?.exists()) {
          tx.update(songRef, { moderation_status: 'removed', review_note: payload.note });
        }
        if (albumRef && albumSnap?.exists()) {
          tx.update(albumRef, { moderation_status: 'removed', review_note: payload.note });
        }
        if (listRef && listSnap?.exists()) {
          tx.update(listRef, { is_public: false, review_note: payload.note });
        }

        if (resolveActorUid(payload.audit)) {
          tx.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(payload.audit, resolveActorUid(payload.audit)));
        }
      });
    },

    async createGenre(genre: Genre, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.genres, genre.id).withConverter(genreConverter), genre);
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async deleteGenre(genreId: string, audit: AuditMeta): Promise<{ deleted: boolean; refCount?: number }> {
      const refsSnap = await getDocs(
        query(collection(db, COLLECTIONS.songs), where('genre_id', '==', genreId), limit(1))
      );
      if (!refsSnap.empty) {
        return { deleted: false, refCount: refsSnap.size };
      }
      const batch = writeBatch(db);
      batch.delete(doc(db, COLLECTIONS.genres, genreId));
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
      return { deleted: true };
    },

    async createRoom(room: ListeningRoom, audit: AuditMeta): Promise<void> {
      const hostUid = resolveActorUid(audit) || room.hostId;
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.listeningRooms, room.id), {
        title: room.name,
        host_id: hostUid,
        member_ids: [hostUid],
        max_members: 6,
        track_title: room.track,
        is_playing: false,
        allow_add: true,
        allow_reorder: false,
        allow_skip: false,
        reaction_counts: {},
        last_seen: { [hostUid]: serverTimestamp() },
        active_at_ms: Date.now(),
      });
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async closeRoom(payload: CloseRoomPayload): Promise<void> {
      const batch = writeBatch(db);
      batch.delete(doc(db, COLLECTIONS.listeningRooms, payload.roomId));
      if (payload.lockHost) {
        batch.update(doc(db, COLLECTIONS.users, payload.hostId), {
          account_status: 'locked',
          lock_reason: `Vi phạm quy định phòng nghe ${payload.roomName}`,
        });
      }
      if (payload.audit.actorUid) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(payload.audit));
      }
      await batch.commit();
    },

    async saveEditorialList(list: EditorialList, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.playlists, list.id).withConverter(editorialListConverter), list, { merge: true });
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async updateDiscoveryConfig(patch: Partial<DiscoveryConfig>, audit?: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      if (patch.plans) {
        const tierDocs = buildTierPolicyDocs(patch.plans);
        batch.set(doc(db, COLLECTIONS.tierPolicies, 'free'), tierDocs.free, { merge: true });
        batch.set(doc(db, COLLECTIONS.tierPolicies, 'premium'), tierDocs.premium, { merge: true });
      }
      if (patch.spotlight !== undefined || patch.ranking !== undefined) {
        batch.set(
          doc(db, COLLECTIONS.config, DISCOVERY_DOC_ID),
          {
            ...(patch.spotlight !== undefined ? { spotlight: patch.spotlight } : {}),
            ...(patch.ranking !== undefined ? { ranking: patch.ranking } : {}),
          },
          { merge: true }
        );
      }
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async saveArtistProfile(artist: Artist, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      const ref = doc(db, COLLECTIONS.artists, artist.id);
      if (audit.role === 'artist') {
        // Tuân thủ firestore.rules: Artist chỉ được sửa name, name_lowercase, bio, avatar_url, cover_url, updated_at
        batch.update(ref, {
          name: artist.name,
          name_lowercase: artist.name.trim().toLowerCase(),
          bio: artist.bio,
          avatar_url: artist.cover ?? null,
          updated_at: serverTimestamp(),
        });
      } else if (audit.role === 'editor' || audit.role === 'publisher') {
        batch.set(
          ref,
          {
            name: artist.name,
            name_lowercase: artist.name.trim().toLowerCase(),
            bio: artist.bio,
            avatar_url: artist.cover ?? null,
            ...(audit.role === 'editor' ? { is_verified: artist.verified } : {}),
            updated_at: serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        batch.set(ref.withConverter(artistConverter), artist, { merge: true });
      }
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async saveCompany(company: Company, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      const ref = doc(db, COLLECTIONS.publishers, company.id);
      if (audit.role === 'publisher') {
        // Tuân thủ firestore.rules: Publisher đại diện chỉ được sửa name và logo_url
        batch.update(ref, {
          name: company.name,
          ...(company.logoUrl !== undefined ? { logo_url: company.logoUrl ?? '' } : {}),
        });
      } else {
        batch.set(ref.withConverter(companyConverter), company, { merge: true });
      }
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async updateUserAccess(
      userId: string,
      patch: { locked: boolean; role: AdminRole; note: string },
      audit: AuditMeta
    ): Promise<void> {
      const batch = writeBatch(db);
      batch.update(doc(db, COLLECTIONS.users, userId), {
        account_status: patch.locked ? 'locked' : 'active',
        lock_reason: patch.locked ? patch.note : '',
      });
      if (patch.role !== 'listener') {
        batch.set(
          doc(db, COLLECTIONS.userRoles, `${userId}__${patch.role}`),
          {
            user_id: userId,
            role_code: patch.role,
            granted_by: audit.actorUid ?? '',
            granted_at: serverTimestamp(),
          },
          { merge: true }
        );
      }
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async createBanner(banner: HomeBanner, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.homeBanners, banner.id).withConverter(homeBannerConverter), banner);
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async updateBannerActive(bannerId: string, active: boolean, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.update(doc(db, COLLECTIONS.homeBanners, bannerId), { is_active: active });
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async deleteBanner(bannerId: string, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.delete(doc(db, COLLECTIONS.homeBanners, bannerId));
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async submitReport(report: ReportRecord, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.reports, report.id), {
        user_id: resolveActorUid(audit),
        feedback_type: report.kind,
        related_song_id: report.target ?? '',
        title: report.name,
        description: report.reason,
        status: 'open',
        created_at: serverTimestamp(),
      });
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async submitArtistReport(report: ArtistReport, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.artistReports, report.id), {
        user_id: resolveActorUid(audit),
        feedback_type: 'song_issue',
        related_song_id: report.songId,
        related_song_title: report.songTitle,
        publisher_id: report.publisherId,
        artist_id: report.artistId,
        description: report.reason,
        status: 'open',
        created_at: serverTimestamp(),
      });
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async resolveArtistReport(id: string, reply: string, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.update(doc(db, COLLECTIONS.artistReports, id), {
        admin_reply: reply,
        resolution_note: reply,
        status: 'resolved',
        handled_by: resolveActorUid(audit),
        updated_at: serverTimestamp(),
      });
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async saveUserPlaylist(uid: string, playlist: UserPlaylist, audit?: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(
        doc(db, COLLECTIONS.playlists, playlist.id),
        {
          name: playlist.name,
          owner_id: uid,
          category: 'user',
          is_public: playlist.access === 'public',
          song_ids: playlist.songs,
        },
        { merge: true }
      );
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async updateUserSettings(uid: string, patch: Partial<UserSettings>): Promise<void> {
      const mapped: DocumentData = { user_id: uid };
      if (patch.streamQuality) mapped.audio_quality = patch.streamQuality;
      if (typeof patch.wifiOnly === 'boolean') mapped.wifi_only_download = patch.wifiOnly;
      if (typeof patch.dataSaver === 'boolean') mapped.data_saver = patch.dataSaver;
      if (patch.lang) mapped.language_code = patch.lang;
      await setDoc(doc(db, COLLECTIONS.userSettings, uid), mapped, { merge: true });
    },

    async saveUserDocPatch(uid: string, patch: Record<string, unknown>): Promise<void> {
      await setDoc(doc(db, COLLECTIONS.users, uid), patch, { merge: true });
    },

    subscribeUsersAdmin(onUsers: (users: UserRecord[]) => void, onError?: (err: Error) => void): () => void {
      return onSnapshot(
        collection(db, COLLECTIONS.users).withConverter(userConverter),
        (snap) => {
          onUsers(snap.docs.map((d) => d.data()));
        },
        (err) => {
          onError?.(err);
        }
      );
    },

    async updateUserRecord(user: UserRecord, audit?: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.users, user.id).withConverter(userConverter), user, { merge: true });
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async logExport(entry: ExportLog, audit: AuditMeta): Promise<void> {
      const batch = writeBatch(db);
      batch.set(doc(db, COLLECTIONS.exportLogs, entry.id).withConverter(exportLogConverter), entry);
      if (audit && resolveActorUid(audit)) {
        batch.set(doc(collection(db, COLLECTIONS.auditLogs)), makeAuditPayload(audit, resolveActorUid(audit)));
      }
      await batch.commit();
    },

    async appendAudit(entry: AuditEntry): Promise<void> {
      await addDoc(collection(db, COLLECTIONS.auditLogs).withConverter(auditEntryConverter), entry);
    },

    ...createCommunityRepositoryMethods(db, makeAuditPayload),
  };
}

export async function toggleFavoriteDoc(db: Firestore, uid: string, songId: string, exists: boolean): Promise<void> {
  const refDoc = doc(db, COLLECTIONS.userFavorites, `${uid}__${songId}`);
  if (exists) {
    await deleteDoc(refDoc);
  } else {
    await setDoc(refDoc, {
      user_id: uid,
      song_id: songId,
      created_at: serverTimestamp(),
    });
  }
}

export async function updateDocServerTimestamp(db: Firestore, collectionName: string, id: string, field: string): Promise<void> {
  await updateDoc(doc(db, collectionName, id), { [field]: serverTimestamp() });
}
