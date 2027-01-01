import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import {
  accessSummary,
  allowedPagesForRole,
  canModerateRole,
  capPreviewDuration,
  isListenerRole,
  NAVIGATION,
  PAGES,
  ROLE_KEYS,
  ROLES,
} from '@/auth/permissions';
import { Artwork, InitialAvatar } from '@/components/Artwork';
import { DialogModal, InfoList } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { EmptyState, StatusTag, TierPill } from '@/components/StatusTag';
import { getFirebaseServices, isFirestoreStoreEnabled } from '@/lib/firebase';
import { clearSharedSongParamFromUrl, readSharedSongIdFromUrl } from '@/lib/shareLinks';
import { isPlayable } from '@/lib/trend';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { formatDate, formatTime, norm } from '@/lib/format';
import {
  NOTIFICATION_TYPE_LABELS,
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
  subscribeUserNotifications,
  type UserNotification,
} from '@/services/notifications';
import type { PageKey, RoleKey, TrackKind } from '@/lib/types';

import { OverviewPage } from '@/features/overview/OverviewPage';
import { TracksPage } from '@/features/catalog/TracksPage';
import { TopChartsPage } from '@/features/catalog/TopChartsPage';
import { ReleaseFormModal } from '@/features/catalog/ReleaseFormModal';
import { GenreDetailPage } from '@/features/detail/GenreDetailPage';
import { ArtistDetailPage } from '@/features/detail/ArtistDetailPage';
import { PlaylistDetailPage } from '@/features/detail/PlaylistDetailPage';
import { PublisherDetailPage } from '@/features/detail/PublisherDetailPage';
import { TrackDetailPage } from '@/features/detail/TrackDetailPage';
import { DetailNavContext } from '@/features/detail/detailNavContext';
import type { DetailTarget } from '@/features/detail/types';
import { toGenreDetailTarget } from '@/lib/genres';
import { UsersPage } from '@/features/users/UsersPage';
import { CompanyPage, PublishersPage } from '@/features/users/PublishersPage';
import { ArtistModal, ArtistsPage, ProfilePage } from '@/features/users/ArtistsPage';
import { ReportsPage } from '@/features/moderation/ReportsPage';
import { ArtistReportsPage } from '@/features/moderation/ArtistReportsPage';
import { CurationPage, PlaylistEditModal, SpotlightModal } from '@/features/editorial/CurationPage';
import { BannersPage } from '@/features/editorial/BannersPage';
import { TiersPage } from '@/features/tiers/TiersPage';
import { OrdersPage } from '@/features/tiers/OrdersPage';
import { GenresPage } from '@/features/system/GenresPage';
import { RoomsPage } from '@/features/system/RoomsPage';
import { ExportsPage } from '@/features/system/ExportsPage';
import { AuditPage } from '@/features/system/AuditPage';
import { LibraryPage } from '@/features/listener/LibraryPage';
import { SettingsPage } from '@/features/listener/SettingsPage';
import { UserProfilePage } from '@/features/listener/UserProfilePage';
import { AiPlaylistPage } from '@/features/ai/AiPlaylistPage';
import { FriendsPage } from '@/features/social/FriendsPage';
import { PremiumPage } from '@/features/billing/PremiumPage';
import { KaraokePlayerModal } from '@/features/player/KaraokePlayerModal';
import { NowPlayingSidePanel } from '@/features/player/NowPlayingSidePanel';

export function ConsoleLayout() {
  const {
    role,
    page,
    drawerOpen,
    canBack,
    canForward,
    navigate,
    goIntro,
    signOutUser,
    travel,
    setDrawerOpen,
    authMode,
    firebaseUser,
    activeArtistId,
    activePublisherId,
  } = useAuth();
  const {
    data,
    artistName,
    currentProfile,
    effectiveQualityLabel,
    markNotificationsSeen,
    sendFeedback,
    showToast,
  } = useDemoStore();
  const {
    currentSongId,
    playerPlaying,
    playerCurrentTime,
    playerDuration,
    playerVolume,
    playerMuted,
    playerLoop,
    vinylMode,
    toggleVinylMode,
    playTrack,
    stepTrack,
    seekTrack,
    setPlayerVolume,
    togglePlayerMute,
    togglePlayerLoop,
    stopPlayer,
  } = useAudio();

  const [finderOpen, setFinderOpen] = useState(false);
  const [finderQuery, setFinderQuery] = useState('');
  const [newsOpen, setNewsOpen] = useState(false);
  const [notifTab, setNotifTab] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [karaokeOpen, setKaraokeOpen] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [detailStack, setDetailStack] = useState<DetailTarget[]>(() => {
    const sharedId = readSharedSongIdFromUrl();
    return sharedId ? [{ type: 'song', id: sharedId }] : [];
  });
  const detailTarget = detailStack.length ? detailStack[detailStack.length - 1] : null;

  const openDetail = (target: DetailTarget) => {
    setDetailStack((prev) => {
      const top = prev[prev.length - 1];
      if (top && top.type === target.type && top.id === target.id) return prev;
      return [...prev, target];
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const setInspectTrackId = (id: string | null) => {
    if (!id) {
      setDetailStack([]);
      return;
    }
    const found = data.tracks.find((t) => t.id === id);
    openDetail({ type: found?.kind === 'Album' ? 'album' : 'song', id });
  };

  const goBackDetail = () => {
    setDetailStack((prev) => prev.slice(0, -1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateClearingDetail = (nextPage: PageKey, nextRole?: RoleKey) => {
    setDetailStack([]);
    navigate(nextPage, nextRole);
  };
  const [releaseModal, setReleaseModal] = useState<{ open: boolean; kind?: TrackKind; editId?: string }>({ open: false });
  const [editArtistId, setEditArtistId] = useState<string | null>(null);
  const [editPlaylistId, setEditPlaylistId] = useState<string | null>(null);
  const [spotlightOpen, setSpotlightOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [fbKind, setFbKind] = useState('feedback');
  const [fbTitle, setFbTitle] = useState('');
  const [fbReason, setFbReason] = useState('');
  const [fbErr, setFbErr] = useState('');

  const switcherRef = useRef<HTMLDetailsElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const omniRef = useRef<HTMLDivElement | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const sharedId = readSharedSongIdFromUrl();
    if (sharedId && data.tracks.some((t) => t.id === sharedId)) {
      clearSharedSongParamFromUrl();
    }
  }, [data.tracks]);

  useEffect(() => {
    if (!isFirestoreStoreEnabled || !firebaseUser?.uid) return;
    const services = getFirebaseServices();
    if (!services) return;
    return subscribeUserNotifications(services.db, firebaseUser.uid, setNotifications);
  }, [firebaseUser?.uid]);

  const activeNotifications = isFirestoreStoreEnabled && firebaseUser ? notifications : [];
  const unreadNotifCount = activeNotifications.filter((n) => !n.isRead).length;
  const visibleNotifications =
    notifTab === 'unread' ? activeNotifications.filter((n) => !n.isRead) : activeNotifications;

  const s = accessSummary(role);
  const meta = ROLES[role];
  const profile = currentProfile(role);
  const hasUnread =
    isFirestoreStoreEnabled && firebaseUser
      ? unreadNotifCount > 0 || data.audit.some((a) => a.at > data.seen)
      : data.audit.some((a) => a.at > data.seen);

  const myTracks = useMemo(
    () =>
      data.tracks.filter((t) =>
        role === 'artist' ? t.artist === activeArtistId : role === 'publisher' ? t.publisher === activePublisherId : true
      ),
    [activeArtistId, activePublisherId, data.tracks, role]
  );

  // Nghệ sĩ (và vai trò nghe nhạc) được nghe toàn bộ bài hát đã duyệt; chỉ giới hạn chỉnh sửa ở bài tự phát hành.
  const playableCatalog = useMemo(() => {
    if (role === 'artist' || isListenerRole(role)) {
      return data.tracks.filter((t) => t.status === 'approved' || t.artist === activeArtistId);
    }
    if (role === 'publisher') {
      return data.tracks.filter((t) => t.status === 'approved' || t.publisher === activePublisherId);
    }
    return data.tracks;
  }, [activeArtistId, activePublisherId, data.tracks, role]);

  const ownArtist = useMemo(
    () => data.artists.find((a) => a.id === activeArtistId) || data.artists[0],
    [activeArtistId, data.artists]
  );

  const activeSong = useMemo(() => {
    if (!currentSongId) return undefined;
    const cur = playableCatalog.find((t) => t.id === currentSongId);
    return isPlayable(cur) ? cur : undefined;
  }, [currentSongId, playableCatalog]);

  const hasMiniPlayer = !s.isLocked && Boolean(activeSong);

  const queueTracks = useMemo(
    () => playableCatalog.filter((t) => isPlayable(t) && (t.status === 'approved' || t.id === currentSongId)),
    [currentSongId, playableCatalog]
  );

  const badges: Partial<Record<PageKey, number>> = useMemo(
    () => ({
      review: myTracks.filter((t) => t.status === 'pending').length,
      reports: data.reports.filter((r) => r.status === 'open').length,
      'artist-reports': data.artistReports.filter((r) => r.status === 'open').length,
      rooms: data.rooms.filter((r) => r.active).length,
      releases: myTracks.filter((t) => t.status === (role === 'publisher' ? 'ready' : 'rejected')).length,
    }),
    [data.artistReports, data.reports, data.rooms, myTracks, role]
  );

  const navGroups = useMemo(() => {
    const groups = NAVIGATION[role].map((g) => ({ label: g.label, items: [...g.items] }));
    if (role === 'artist' && !groups[0].items.includes('top')) {
      groups[0].items.push('top');
    }
    return groups;
  }, [role]);

  const finderResults = useMemo(() => {
    const q = norm(finderQuery);
    const links = allowedPagesForRole(role)
      .filter((id) => norm(PAGES[id][0]).includes(q))
      .map((id) => ({ type: 'page' as const, id, label: PAGES[id][0], icon: PAGES[id][1] }));
    const genres = q
      ? data.genres
          .filter((g) => norm(g.name).includes(q))
          .slice(0, 5)
          .map((g) => ({ type: 'genre' as const, genre: g }))
      : [];
    const scopeTracks =
      isListenerRole(role) || role === 'artist' || role === 'publisher'
        ? playableCatalog
        : data.tracks;
    const tracks = scopeTracks
      .filter((t) => norm(`${t.name} ${artistName(t)} ${t.genre}`).includes(q))
      .slice(0, 10)
      .map((t) => ({ type: 'track' as const, track: t }));
    return { links, genres, tracks };
  }, [artistName, data.genres, data.tracks, finderQuery, playableCatalog, role]);

  // Close popovers on outside click / keyboard shortcuts
  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (omniRef.current && !omniRef.current.contains(target)) {
        setFinderOpen(false);
      }
      if (switcherRef.current && !switcherRef.current.contains(target)) {
        switcherRef.current.open = false;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setFinderOpen(false);
        if (switcherRef.current) switcherRef.current.open = false;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setFinderOpen(true);
        findInputRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [setDrawerOpen]);

  const recentNews = canModerateRole(role)
    ? data.audit.slice(0, 8)
    : data.audit.filter((a) => myTracks.some((t) => t.name === a.target) || a.who === meta.displayName).slice(0, 8);

  const renderPageContent = () => {
    if (detailTarget) {
      if (detailTarget.type === 'song' || detailTarget.type === 'album') {
        return (
          <TrackDetailPage
            key={`${detailTarget.type}-${detailTarget.id}`}
            trackId={detailTarget.id}
            onBack={goBackDetail}
            onEdit={(id) => setReleaseModal({ open: true, editId: id })}
            onOpenDetail={openDetail}
          />
        );
      }
      if (detailTarget.type === 'playlist') {
        return (
          <PlaylistDetailPage
            key={`playlist-${detailTarget.id}`}
            playlistId={detailTarget.id}
            onBack={goBackDetail}
            onOpenDetail={openDetail}
          />
        );
      }
      if (detailTarget.type === 'artist') {
        return (
          <ArtistDetailPage
            key={`artist-${detailTarget.id}`}
            artistId={detailTarget.id}
            onBack={goBackDetail}
            onOpenDetail={openDetail}
          />
        );
      }
      if (detailTarget.type === 'publisher') {
        return (
          <PublisherDetailPage
            key={`publisher-${detailTarget.id}`}
            publisherId={detailTarget.id}
            onBack={goBackDetail}
            onOpenDetail={openDetail}
          />
        );
      }
      if (detailTarget.type === 'genre') {
        return (
          <GenreDetailPage
            key={`genre-${detailTarget.id}-${detailTarget.name || ''}`}
            genreId={detailTarget.id}
            genreName={detailTarget.name}
            onBack={goBackDetail}
            onOpenDetail={openDetail}
          />
        );
      }
    }

    if (role === 'locked' && page !== 'settings') {
      return (
        <OverviewPage
          onInspectTrack={setInspectTrackId}
          onCreateRelease={(kind) => setReleaseModal({ open: true, kind })}
          onOpenFeedback={() => {
            setFbErr('');
            setFeedbackOpen(true);
          }}
          onEditArtist={setEditArtistId}
          onEditPlaylist={setEditPlaylistId}
          onOpenSpotlight={() => setSpotlightOpen(true)}
        />
      );
    }

    switch (page) {
      case 'home':
        return (
          <OverviewPage
            onInspectTrack={setInspectTrackId}
            onOpenDetail={openDetail}
            onCreateRelease={(kind) => setReleaseModal({ open: true, kind })}
            onOpenFeedback={() => {
              setFbErr('');
              setFeedbackOpen(true);
            }}
            onEditArtist={setEditArtistId}
            onEditPlaylist={setEditPlaylistId}
            onOpenSpotlight={() => setSpotlightOpen(true)}
          />
        );
      case 'releases':
      case 'review':
      case 'catalog':
        return (
          <TracksPage
            mode={page}
            onInspectTrack={setInspectTrackId}
            onEditTrack={(id) => setReleaseModal({ open: true, editId: id })}
            onCreateRelease={(kind) => setReleaseModal({ open: true, kind })}
          />
        );
      case 'top':
        return <TopChartsPage onInspectTrack={setInspectTrackId} onOpenDetail={openDetail} />;
      case 'library':
        return <LibraryPage onInspectTrack={setInspectTrackId} onOpenDetail={openDetail} />;
      case 'ai-playlist':
        return <AiPlaylistPage onInspectTrack={setInspectTrackId} />;
      case 'friends':
        return <FriendsPage onInspectTrack={setInspectTrackId} />;
      case 'premium':
        return <PremiumPage />;
      case 'settings':
        return (
          <SettingsPage
            onOpenFeedback={() => {
              setFbErr('');
              setFeedbackOpen(true);
            }}
          />
        );
      case 'users':
        return <UsersPage />;
      case 'publishers':
        return <PublishersPage onOpenDetail={openDetail} />;
      case 'company':
        return <CompanyPage onOpenDetail={openDetail} />;
      case 'artists':
        return <ArtistsPage onOpenDetail={openDetail} />;
      case 'profile':
        return role === 'artist' ? (
          <ProfilePage onInspectTrack={setInspectTrackId} onOpenDetail={openDetail} />
        ) : (
          <UserProfilePage onInspectTrack={setInspectTrackId} onOpenDetail={openDetail} />
        );
      case 'reports':
        return <ReportsPage onInspectTrack={setInspectTrackId} />;
      case 'artist-reports':
        return <ArtistReportsPage onInspectTrack={setInspectTrackId} />;
      case 'curation':
        return (
          <CurationPage
            onEditPlaylist={setEditPlaylistId}
            onOpenSpotlight={() => setSpotlightOpen(true)}
            onOpenDetail={openDetail}
          />
        );
      case 'banners':
        return <BannersPage />;
      case 'tiers':
        return <TiersPage />;
      case 'orders':
        return <OrdersPage />;
      case 'genres':
        return <GenresPage onOpenDetail={openDetail} />;
      case 'rooms':
        return <RoomsPage />;
      case 'exports':
        return <ExportsPage />;
      case 'audit':
        return <AuditPage />;
      default:
        return (
          <OverviewPage
            onInspectTrack={setInspectTrackId}
            onOpenDetail={openDetail}
            onCreateRelease={(kind) => setReleaseModal({ open: true, kind })}
            onOpenFeedback={() => {
              setFbErr('');
              setFeedbackOpen(true);
            }}
            onEditArtist={setEditArtistId}
            onEditPlaylist={setEditPlaylistId}
            onOpenSpotlight={() => setSpotlightOpen(true)}
          />
        );
    }
  };

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const t = fbTitle.trim();
    const r = fbReason.trim();
    if (!t || !r) {
      setFbErr('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    sendFeedback(fbKind, t, r, role);
    setFeedbackOpen(false);
    setFbTitle('');
    setFbReason('');
    setFbErr('');
  };

  const rawDuration = activeSong?.id === currentSongId && playerDuration > 0 ? playerDuration : activeSong?.duration || 24;
  const duration = capPreviewDuration(rawDuration, role === 'guest', data.plans);
  const elapsed = activeSong?.id === currentSongId ? Math.min(playerCurrentTime, duration) : 0;
  const progressValue = duration > 0 ? Math.round((elapsed / duration) * 1000) : 0;
  const effectiveVol = playerMuted ? 0 : playerVolume;

  const editingArtist = editArtistId ? data.artists.find((a) => a.id === editArtistId) || null : null;
  const editingPlaylist = editPlaylistId ? data.lists.find((l) => l.id === editPlaylistId) || null : null;

  const showNowPlayingPanel = hasMiniPlayer && nowPlayingOpen && Boolean(activeSong);

  return (
    <DetailNavContext.Provider value={openDetail}>
      <div
        id="console-app"
        className={[!hasMiniPlayer ? 'no-mini' : '', showNowPlayingPanel ? 'with-now-playing' : '']
          .filter(Boolean)
          .join(' ')}
      >
      {/* Fixed Topbar */}
      <header id="bar" className={finderOpen ? 'finding' : ''}>
        <button
          type="button"
          className="icon-btn"
          id="menu"
          aria-label="Danh mục"
          aria-controls="rail"
          aria-expanded={drawerOpen}
          onClick={() => setDrawerOpen(!drawerOpen)}
        >
          <Icon name="menu" />
        </button>

        <div className="travel">
          <button type="button" className="icon-btn" aria-label="Quay lại" disabled={!canBack} onClick={() => travel(-1)}>
            <Icon name="chevron" />
          </button>
          <button type="button" className="icon-btn" aria-label="Đi tới" disabled={!canForward} onClick={() => travel(1)}>
            <Icon name="chevron" />
          </button>
        </div>

        <div className="omni" ref={omniRef}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Tìm kiếm"
            onClick={() => {
              setFinderOpen(true);
              findInputRef.current?.focus();
            }}
          >
            <Icon name="search" />
          </button>
          <input
            type="search"
            id="global-find"
            ref={findInputRef}
            aria-label="Tìm kiếm"
            aria-controls="results"
            autoComplete="off"
            placeholder="Tìm bài hát, nghệ sĩ hoặc chức năng"
            value={finderQuery}
            onFocus={() => setFinderOpen(true)}
            onChange={(e) => {
              setFinderQuery(e.target.value);
              setFinderOpen(true);
            }}
          />
          <kbd>Ctrl K</kbd>
          {finderOpen ? (
            <div className="omni-results">
              <div className="line">
                <b>Kết quả tìm kiếm</b>
                <button
                  type="button"
                  className="icon-btn"
                  title="Đóng tìm kiếm"
                  aria-label="Đóng tìm kiếm"
                  onClick={() => {
                    setFinderOpen(false);
                    setFinderQuery('');
                  }}
                >
                  <Icon name="close" />
                </button>
              </div>
              <div id="results">
                {finderResults.links.length ||
                finderResults.genres.length ||
                finderResults.tracks.length ? (
                  <>
                    {finderResults.links.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className="history"
                        onClick={() => {
                          setFinderOpen(false);
                          setFinderQuery('');
                          navigateClearingDetail(item.id);
                        }}
                      >
                        <Icon name={item.icon} />
                        {item.label}
                      </button>
                    ))}
                    {finderResults.genres.map(({ genre }) => (
                      <button
                        key={`g-${genre.id}`}
                        type="button"
                        className="history"
                        onClick={() => {
                          setFinderOpen(false);
                          setFinderQuery('');
                          openDetail(toGenreDetailTarget(genre));
                        }}
                      >
                        <Icon name="queue" />
                        <div className="grow">
                          <strong>{genre.name}</strong>
                          <small className="sub">Thể loại</small>
                        </div>
                      </button>
                    ))}
                    {finderResults.tracks.map(({ track }) => (
                      <button
                        key={track.id}
                        type="button"
                        className="history"
                        onClick={() => {
                          setFinderOpen(false);
                          setFinderQuery('');
                          setInspectTrackId(track.id);
                        }}
                      >
                        <Artwork item={track} />
                        <div className="grow">
                          <strong>{track.name}</strong>
                          <small className="sub">{artistName(track)}</small>
                        </div>
                        <StatusTag code={track.status} />
                      </button>
                    ))}
                  </>
                ) : (
                  <EmptyState />
                )}
              </div>
            </div>
          ) : null}
        </div>

        <div className="top-group">
          <button
            type="button"
            className={`icon-btn ${hasUnread ? 'alert' : ''}`}
            title="Thông báo"
            aria-label="Thông báo"
            onClick={() => {
              markNotificationsSeen();
              setNewsOpen(true);
            }}
          >
            <Icon name="bell" />
          </button>

          {authMode === 'demo' ? (
            <>
              <details className="switcher" ref={switcherRef}>
                <summary title="Chuyển tài khoản" aria-label={`Chuyển tài khoản, hiện tại là ${meta.label}`}>
                  <Icon name={meta.icon} />
                  {meta.label}
                  <Icon name="down" />
                </summary>
                <nav className="roles" aria-label="Chuyển tài khoản">
                  {ROLE_KEYS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className="role"
                      aria-pressed={role === id}
                      onClick={() => {
                        if (switcherRef.current) switcherRef.current.open = false;
                        navigate('home', id);
                      }}
                    >
                      <Icon name={ROLES[id].icon} />
                      {ROLES[id].label}
                      {id === role ? <Icon name="check" /> : null}
                    </button>
                  ))}
                </nav>
              </details>

              <div className="mobile-roles">
                <label className="select">
                  <select
                    aria-label="Chuyển tài khoản"
                    id="role-switch"
                    value={role}
                    onChange={(e) => navigate('home', e.target.value as RoleKey)}
                  >
                    {ROLE_KEYS.map((id) => (
                      <option key={id} value={id}>
                        {ROLES[id].label}
                      </option>
                    ))}
                  </select>
                  <Icon name="down" />
                </label>
              </div>
            </>
          ) : (
            <TierPill>{meta.label}</TierPill>
          )}

          <button
            type="button"
            className="account"
            aria-label={profile.name}
            title={profile.name}
            onClick={() => setAccountOpen(true)}
          >
            <InitialAvatar
              name={role === 'artist' && ownArtist ? ownArtist.name : profile.name}
              src={
                role === 'artist' && ownArtist?.cover
                  ? ownArtist.cover
                  : firebaseUser?.photoURL || profile.avatarUrl
              }
              size={38}
              fallbackToLogo={isListenerRole(role) || role === 'locked'}
            />
          </button>
        </div>
      </header>

      {/* Mobile Drawer Backdrop */}
      <button type="button" id="shade" aria-label="Đóng điều hướng" onClick={() => setDrawerOpen(false)} />

      {/* Sidebar Rail */}
      <aside id="rail" aria-label="Điều hướng">
        <button type="button" className="brand" aria-label="GrandSoniq" onClick={goIntro}>
          <img src="/assets/logo.png" alt="" />
          <span>GrandSoniq</span>
        </button>
        <div className="rail-items">
          {navGroups.map((group, gi) => (
            <section key={group.label} className="nav-group" aria-label={group.label}>
              {gi > 0 ? <h3>{group.label}</h3> : null}
              {group.items.map((id) => {
                const [label, glyph] = PAGES[id];
                const active = page === id;
                const displayLabel = id === 'reports' ? 'Báo cáo' : id === 'top' ? 'Lượt nghe' : label;
                const count = badges[id] || 0;
                return (
                  <button
                    key={id}
                    type="button"
                    className="nav-link"
                    data-id={id}
                    aria-current={!detailTarget && active ? 'page' : undefined}
                    onClick={() => navigateClearingDetail(id)}
                  >
                    <span className="nav-glyph">
                      <Icon name={active && id === 'home' ? 'wave' : glyph} />
                    </span>
                    {displayLabel}
                    {count > 0 ? <span className="nav-count">{count}</span> : null}
                  </button>
                );
              })}
            </section>
          ))}
        </div>
      </aside>

      {/* Main Content */}
      <main id="main" ref={mainRef} tabIndex={-1}>
        {renderPageContent()}
      </main>

      {/* Persistent Mini Player */}
      {hasMiniPlayer ? (
        <section id="mini" aria-label="Trình phát nhạc">
          {activeSong ? (
            <>
              <button
                type="button"
                className="playing-name song-info"
                title="Chi tiết bài hát"
                onClick={() => setInspectTrackId(activeSong.id)}
              >
                <span
                  className={vinylMode ? `vinyl-spin ${playerPlaying ? 'spinning' : ''}` : ''}
                  style={{ display: 'inline-flex', borderRadius: '50%', overflow: 'hidden' }}
                >
                  <Artwork item={activeSong} />
                </span>
                <span className="grow">
                  <b className={activeSong.name.length > 26 ? 'is-marquee' : 'cut'}>{activeSong.name}</b>
                  <span className="sub cut">
                    {artistName(activeSong)} · {effectiveQualityLabel(role)}
                  </span>
                </span>
              </button>

              <div className="console-transport">
                <div className="transport">
                  <button type="button" className="icon-btn" title="Bài trước" aria-label="Bài trước" onClick={() => stepTrack(-1, role)}>
                    <Icon name="prev" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn toggle"
                    title={playerPlaying ? 'Tạm dừng' : 'Phát'}
                    aria-label={playerPlaying ? 'Tạm dừng' : 'Phát'}
                    onClick={() => void playTrack(activeSong.id, role)}
                  >
                    <Icon name={playerPlaying ? 'pause' : 'play'} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Bài tiếp theo"
                    aria-label="Bài tiếp theo"
                    onClick={() => stepTrack(1, role)}
                  >
                    <Icon name="next" />
                  </button>
                </div>
                <div className="position">
                  <span id="at-time">{formatTime(elapsed)}</span>
                  <input
                    type="range"
                    id="progress"
                    min={0}
                    max={1000}
                    step={1}
                    value={progressValue}
                    style={{ ['--played' as string]: `${progressValue / 10}%` }}
                    aria-label="Vị trí phát"
                    aria-valuetext={`${formatTime(elapsed)} / ${formatTime(duration)}`}
                    onChange={(e) => seekTrack(Number(e.target.value) / 1000, activeSong)}
                  />
                  <span id="end-time">{formatTime(duration)}</span>
                </div>
              </div>

              <div className="audio-extras">
                <button
                  type="button"
                  className="icon-btn"
                  aria-label="Bật/tắt đĩa quay"
                  title="Chế độ đĩa quay"
                  aria-pressed={vinylMode}
                  onClick={toggleVinylMode}
                >
                  <Icon name="disc" />
                </button>
                <button
                  type="button"
                  className="icon-btn loop"
                  aria-label="Lặp lại bài hiện tại"
                  title="Lặp lại bài hiện tại"
                  aria-pressed={playerLoop}
                  onClick={togglePlayerLoop}
                >
                  <Icon name="loop" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={effectiveVol ? 'Tắt tiếng' : 'Bật tiếng'}
                  aria-label={effectiveVol ? 'Tắt tiếng' : 'Bật tiếng'}
                  onClick={togglePlayerMute}
                >
                  <Icon name={effectiveVol ? 'volume' : 'mute'} />
                </button>
                <input
                  type="range"
                  id="level"
                  min={0}
                  max={100}
                  value={effectiveVol}
                  style={{ ['--level' as string]: `${effectiveVol}%` }}
                  aria-label="Âm lượng"
                  onChange={(e) => setPlayerVolume(Number(e.target.value))}
                />
                <button
                  type="button"
                  className="icon-btn"
                  title="Lời Karaoke & Điều khiển"
                  aria-label="Lời Karaoke & Điều khiển"
                  onClick={() => setKaraokeOpen(true)}
                >
                  <Icon name="mic" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title="Danh sách chờ"
                  aria-label="Danh sách chờ"
                  onClick={() => setQueueOpen(true)}
                >
                  <Icon name="queue" />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={nowPlayingOpen ? 'Ẩn màn hình Canvas & lời' : 'Mở màn hình Canvas & lời'}
                  aria-label="Màn hình Canvas và lời bài hát"
                  aria-pressed={nowPlayingOpen}
                  onClick={() => setNowPlayingOpen((v) => !v)}
                >
                  <Icon name="panelRight" />
                </button>
                {canModerateRole(role) ? (
                  <button
                    type="button"
                    className="icon-btn"
                    title="Tắt trình phát nhạc"
                    aria-label="Tắt trình phát nhạc"
                    onClick={() => {
                      setNowPlayingOpen(false);
                      setKaraokeOpen(false);
                      setQueueOpen(false);
                      stopPlayer();
                    }}
                  >
                    <Icon name="close" />
                  </button>
                ) : null}
              </div>
            </>
          ) : (
            <div className="blank-listen">
              <Icon name="wave" />
              Chưa có bản thu để phát
            </div>
          )}
        </section>
      ) : null}

      {/* Global Dialogs */}
      <DialogModal
        open={newsOpen}
        title={unreadNotifCount > 0 ? `Trung tâm thông báo (${unreadNotifCount})` : 'Trung tâm thông báo'}
        onClose={() => setNewsOpen(false)}
      >
        {isFirestoreStoreEnabled && firebaseUser ? (
          <>
            <div className="notif-toolbar">
              <div className="tabs">
                <button
                  type="button"
                  aria-pressed={notifTab === 'all'}
                  onClick={() => setNotifTab('all')}
                >
                  Tất cả ({activeNotifications.length})
                </button>
                <button
                  type="button"
                  aria-pressed={notifTab === 'unread'}
                  onClick={() => setNotifTab('unread')}
                >
                  Chưa đọc ({unreadNotifCount})
                </button>
              </div>
              {unreadNotifCount > 0 ? (
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    const services = getFirebaseServices();
                    if (!services) return;
                    void markAllNotificationsRead(services.db, activeNotifications).then((count) => {
                      if (count > 0) showToast(`Đã đánh dấu đã đọc ${count} thông báo.`);
                    });
                  }}
                >
                  Đánh dấu tất cả đã đọc
                </button>
              ) : null}
            </div>
            {visibleNotifications.length ? (
              <div className="notif-list">
                {visibleNotifications.map((item) => (
                  <div key={item.id} className={`notif-item ${item.isRead ? '' : 'unread'}`.trim()}>
                    {!item.isRead ? <span className="notif-dot" aria-hidden="true" /> : null}
                    <button
                      type="button"
                      className="notif-body"
                      onClick={() => {
                        if (!item.isRead) {
                          const services = getFirebaseServices();
                          if (services) void markNotificationRead(services.db, item.id);
                        }
                      }}
                    >
                      <div className="notif-meta">
                        <TierPill tone={item.type === 'security' ? 'lime' : ''}>
                          {NOTIFICATION_TYPE_LABELS[item.type]}
                        </TierPill>
                        <small className="sub">
                          {item.createdAt ? formatDate(item.createdAt) : 'Vừa xong'}
                        </small>
                      </div>
                      <strong>{item.title}</strong>
                      {item.body ? <p>{item.body}</p> : null}
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="Xóa thông báo"
                      aria-label="Xóa thông báo"
                      onClick={() => {
                        const services = getFirebaseServices();
                        if (services) void deleteNotification(services.db, item.id);
                      }}
                    >
                      <Icon name="close" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState message={notifTab === 'unread' ? 'Không còn thông báo chưa đọc.' : 'Chưa có thông báo cá nhân nào.'} />
            )}
          </>
        ) : recentNews.length ? (
          recentNews.map((entry, idx) => (
            <div key={idx} className="history">
              <Icon name="bell" />
              <div className="grow">
                <strong>{entry.what}</strong>
                <span className="sub">
                  {entry.target} · {formatDate(entry.at)}
                </span>
              </div>
            </div>
          ))
        ) : (
          <EmptyState message="Chưa có thông báo." />
        )}
      </DialogModal>

      <DialogModal open={accountOpen} title="Tài khoản" onClose={() => setAccountOpen(false)}>
        <div className="account-modal-hero">
          <div className="pub-hero-avatar">
            <InitialAvatar
              name={role === 'artist' && ownArtist ? ownArtist.name : profile.name}
              src={
                role === 'artist' && ownArtist?.cover
                  ? ownArtist.cover
                  : firebaseUser?.photoURL || profile.avatarUrl
              }
              size={76}
              fallbackToLogo={isListenerRole(role) || role === 'locked'}
            />
          </div>
          <div className="pub-hero-copy">
            <div className="pub-hero-badges">
              <TierPill tone="lime">{meta.label}</TierPill>
              <StatusTag code={s.isLocked ? 'locked' : s.isExpired ? 'expired' : 'active'} />
            </div>
            <h3>{profile.name}</h3>
            <small className="sub">{profile.email || 'Chưa đăng nhập'}</small>
          </div>
        </div>
        {role !== 'admin' && role !== 'editor' && role !== 'publisher' ? (
          <InfoList
            rows={[
              ['Giới tính', profile.gender || 'Chưa cập nhật'],
              ['Ngày sinh', profile.birthDate || 'Chưa cập nhật'],
            ]}
          />
        ) : null}
        <div className="modal-actions">
          {allowedPagesForRole(role).includes('profile') ? (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setAccountOpen(false);
                navigate('profile');
              }}
            >
              Xem hồ sơ
            </button>
          ) : null}
          <button
            type="button"
            className="btn"
            onClick={() => {
              setAccountOpen(false);
              navigate('settings');
            }}
          >
            Cài đặt
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setAccountOpen(false);
              void signOutUser();
            }}
          >
            Đăng xuất
          </button>
          <button type="button" className="btn primary" onClick={() => setAccountOpen(false)}>
            Đóng
          </button>
        </div>
      </DialogModal>

      <DialogModal open={queueOpen} title="Danh sách nghe thử" onClose={() => setQueueOpen(false)}>
        {queueTracks.length ? (
          queueTracks.map((t) => (
            <button
              key={t.id}
              type="button"
              className="history listen-choice"
              onClick={() => {
                setQueueOpen(false);
                void playTrack(t.id, role);
              }}
            >
              <Artwork item={t} />
              <span className="grow">
                <strong className="cut">{t.name}</strong>
                <span className="sub cut">{artistName(t)}</span>
              </span>
              <Icon name={currentSongId === t.id && playerPlaying ? 'pause' : 'play'} />
            </button>
          ))
        ) : (
          <EmptyState message="Chưa có bài hát." />
        )}
      </DialogModal>

      <DialogModal open={feedbackOpen} title="Gửi góp ý & báo lỗi" onClose={() => setFeedbackOpen(false)}>
        <form onSubmit={handleFeedbackSubmit}>
          <div className="form-grid">
            <label className="field">
              Loại phản hồi
              <select value={fbKind} onChange={(e) => setFbKind(e.target.value)}>
                <option value="feedback">Góp ý tính năng</option>
                <option value="bug_report">Báo lỗi ứng dụng</option>
                <option value="song_issue">Báo lỗi bài hát</option>
              </select>
            </label>
            <label className="field">
              Tiêu đề
              <input value={fbTitle} onChange={(e) => setFbTitle(e.target.value)} required maxLength={100} />
            </label>
            <label className="field">
              Nội dung chi tiết
              <textarea value={fbReason} onChange={(e) => setFbReason(e.target.value)} required maxLength={400} />
            </label>
          </div>
          {fbErr ? <p className="error" role="alert">{fbErr}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setFeedbackOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Gửi ngay
            </button>
          </div>
        </form>
      </DialogModal>

      <ReleaseFormModal
        open={releaseModal.open}
        initialKind={releaseModal.kind}
        editTrackId={releaseModal.editId}
        onClose={() => setReleaseModal({ open: false })}
      />

      <ArtistModal key={editingArtist?.id || 'no-artist'} artist={editingArtist} onClose={() => setEditArtistId(null)} />
      <PlaylistEditModal key={editingPlaylist?.id || 'no-list'} list={editingPlaylist} onClose={() => setEditPlaylistId(null)} />
      <SpotlightModal open={spotlightOpen} onClose={() => setSpotlightOpen(false)} />
      <KaraokePlayerModal
        open={karaokeOpen}
        track={activeSong}
        queueTracks={queueTracks}
        onClose={() => setKaraokeOpen(false)}
      />
      <NowPlayingSidePanel
        open={showNowPlayingPanel}
        track={activeSong}
        queueTracks={queueTracks}
        onClose={() => setNowPlayingOpen(false)}
        onOpenKaraoke={() => setKaraokeOpen(true)}
        onInspectTrack={setInspectTrackId}
        onOpenDetail={openDetail}
      />
      </div>
    </DetailNavContext.Provider>
  );
}
