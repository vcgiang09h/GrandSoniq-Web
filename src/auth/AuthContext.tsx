import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FacebookAuthProvider,
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, where, type Firestore } from 'firebase/firestore';
import { allowedPagesForRole, isRoleKey, PAGES, ROLES } from '@/auth/permissions';
import { isStrictFirebaseAuth, mapAuthErrorMessage, resolveRoleFromUserDoc, type AuthUserDoc } from '@/auth/roleResolver';
import { AuthContext, type AuthContextValue, type FirebaseAuthUserInfo } from '@/auth/useAuth';
import { getFirebaseServices, isFirebaseConfigured } from '@/lib/firebase';
import { COLLECTIONS, isRealImageUrl } from '@/lib/repositories/converters';
import { clearLocalSessionToken, ensureDeviceSession } from '@/services/deviceSession';
import type { PageKey, RoleKey } from '@/lib/types';
import { useAudio } from '@/lib/useAudio';

function parseHash(): { mode: 'intro' | 'console'; role: RoleKey; page: PageKey } {
  const [rawRole, rawPage] = window.location.hash.slice(1).split('/');
  if (!isRoleKey(rawRole)) {
    return { mode: 'intro', role: 'admin', page: 'home' };
  }
  const allowed = allowedPagesForRole(rawRole);
  const pageCandidate = rawPage as PageKey | undefined;
  const page: PageKey = pageCandidate && allowed.includes(pageCandidate) ? pageCandidate : 'home';
  return { mode: 'console', role: rawRole, page };
}

function toAuthUserInfo(user: User, docData?: AuthUserDoc | null): FirebaseAuthUserInfo {
  const managedArtists = docData?.managed_artist_ids ?? docData?.managedArtistIds;
  const firstManaged = Array.isArray(managedArtists) && typeof managedArtists[0] === 'string' ? managedArtists[0] : undefined;
  const rawAvatar = docData?.avatar_url || docData?.avatarUrl || user.photoURL || '';
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName:
      docData?.display_name || docData?.displayName || docData?.name || user.displayName || user.email?.split('@')[0] || 'Người dùng',
    photoURL: isRealImageUrl(rawAvatar) ? rawAvatar : undefined,
    providerIds: user.providerData.map((p) => p.providerId),
    artistId: docData?.artist_id || docData?.artistId || firstManaged,
    publisherId: docData?.publisher_id || docData?.publisherId,
  };
}

function extractAuthCode(err: unknown): string {
  return typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
}

/**
 * Tạo document `users/{uid}` theo đúng chuẩn `snake_case` của `firestore.rules` (tuyệt đối không ghi camelCase!).
 */
async function ensureUserDocument(db: Firestore, user: User, fallbackName?: string): Promise<void> {
  const userRef = doc(db, COLLECTIONS.users, user.uid);
  const snap = await getDoc(userRef);
  if (snap.exists()) return;
  await setDoc(userRef, {
    uid: user.uid,
    display_name: fallbackName?.trim() || user.displayName || user.email?.split('@')[0] || 'Người nghe GrandSoniq',
    email: user.email ?? '',
    avatar_url: user.photoURL ?? '',
    listening_tier: 'free',
    account_status: 'active',
    email_verified: false,
    created_at: serverTimestamp(),
  });
}

async function fetchUserRoleCodes(db: Firestore, uid: string): Promise<string[]> {
  const roles = ['admin', 'editor', 'publisher', 'artist'];
  const checks = await Promise.allSettled(
    roles.map((r) => getDoc(doc(db, COLLECTIONS.userRoles, `${uid}__${r}`)))
  );
  const found: string[] = [];
  checks.forEach((res, idx) => {
    if (res.status === 'fulfilled' && res.value.exists()) {
      found.push(roles[idx]);
    }
  });
  return found;
}

async function fetchRepresentedPublisherId(db: Firestore, uid: string): Promise<string | undefined> {
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.publishers), where('representative_uid', '==', uid))
    );
    return snap.docs[0]?.id;
  } catch {
    return undefined;
  }
}

async function fetchOwnedArtistId(db: Firestore, uid: string): Promise<string | undefined> {
  try {
    const snap = await getDocs(
      query(collection(db, COLLECTIONS.artists), where('owner_uid', '==', uid))
    );
    return snap.docs[0]?.id;
  } catch {
    return undefined;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { stopIntro, stopPlayer, pauseIntro } = useAudio();
  const [initial] = useState(parseHash);

  const [mode, setMode] = useState<'intro' | 'console'>(initial.mode);
  const [role, setRole] = useState<RoleKey>(initial.role);
  const [page, setPage] = useState<PageKey>(initial.page);
  const [period, setPeriod] = useState<7 | 28 | 90>(28);
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [curationTab, setCurationTab] = useState<'lists' | 'ranking'>('lists');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [accessModalOpen, setAccessModalOpen] = useState(false);
  const [accessSelectedRole, setAccessSelectedRole] = useState<RoleKey | undefined>(undefined);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseAuthUserInfo | null>(null);
  const [demoSessionActive, setDemoSessionActive] = useState(false);
  const [authReady, setAuthReady] = useState<boolean>(!isFirebaseConfigured);

  const [routeSteps, setRouteSteps] = useState<{ pages: string[]; at: number }>(() =>
    initial.mode === 'console' ? { pages: [`#${initial.role}/${initial.page}`], at: 0 } : { pages: [], at: -1 }
  );
  const routeStepsRef = useRef<{ pages: string[]; at: number }>(routeSteps);
  const roleRef = useRef<RoleKey>(role);
  const modeRef = useRef<'intro' | 'console'>(mode);

  useEffect(() => {
    roleRef.current = role;
  }, [role]);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const recordHash = useCallback((hash: string, fromHistory: boolean, reset = false) => {
    const base = reset ? { pages: [], at: -1 } : routeStepsRef.current;
    const pages = [...base.pages];
    let at = base.at;
    const stateIdx = (window.history.state as { gsPage?: number } | null)?.gsPage;
    if (fromHistory && typeof stateIdx === 'number' && pages[stateIdx] === hash) {
      at = stateIdx;
    } else if (hash !== pages[at]) {
      pages.splice(++at, Infinity, hash);
    }
    const next = { pages, at };
    routeStepsRef.current = next;
    setRouteSteps(next);
    const state = { gsPage: at };
    if (window.location.hash !== hash) {
      window.history.pushState(state, '', hash);
    } else {
      window.history.replaceState(state, '', hash);
    }
  }, []);

  const navigate = useCallback(
    (nextPage: PageKey, nextRole?: RoleKey, fromHistory = false) => {
      const targetRole = nextRole && isRoleKey(nextRole) ? nextRole : roleRef.current;
      const allowed = allowedPagesForRole(targetRole);
      const safePage: PageKey = allowed.includes(nextPage) ? nextPage : 'home';

      stopIntro();
      if (targetRole !== roleRef.current) {
        stopPlayer();
      }
      setAccessModalOpen(false);
      setDrawerOpen(false);
      setMode('console');
      setRole(targetRole);
      setPage(safePage);
      setQuery('');
      setFilter('all');
      setCurationTab('lists');
      recordHash(`#${targetRole}/${safePage}`, fromHistory, modeRef.current === 'intro');
      window.scrollTo(0, 0);
    },
    [recordHash, stopIntro, stopPlayer]
  );

  const goIntro = useCallback(() => {
    stopPlayer();
    stopIntro();
    setDrawerOpen(false);
    setAccessModalOpen(false);
    setMode('intro');
    if (window.location.hash !== '#index') {
      window.history.pushState(null, '', '#index');
    }
    window.scrollTo(0, 0);
  }, [stopIntro, stopPlayer]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const services = getFirebaseServices();
    if (!services) {
      throw new Error('Firebase chưa được cấu hình trong .env.local.');
    }
    try {
      const cred = await signInWithEmailAndPassword(services.auth, email.trim(), password);
      await ensureUserDocument(services.db, cred.user).catch(() => undefined);
      await ensureDeviceSession(services.db, cred.user.uid, true).catch(() => undefined);
      setAccessModalOpen(false);
    } catch (err) {
      throw new Error(mapAuthErrorMessage(extractAuthCode(err)), { cause: err });
    }
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, displayName: string) => {
    const services = getFirebaseServices();
    if (!services) {
      throw new Error('Firebase chưa được cấu hình trong .env.local.');
    }
    try {
      const cred = await createUserWithEmailAndPassword(services.auth, email.trim(), password);
      const cleanName = displayName.trim();
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
      }
      await ensureUserDocument(services.db, cred.user, cleanName).catch(() => undefined);
      setAccessModalOpen(false);
    } catch (err) {
      throw new Error(mapAuthErrorMessage(extractAuthCode(err)), { cause: err });
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    const services = getFirebaseServices();
    if (!services) {
      throw new Error('Firebase chưa được cấu hình trong .env.local.');
    }
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(services.auth, provider);
      await ensureUserDocument(services.db, cred.user).catch(() => undefined);
      setAccessModalOpen(false);
    } catch (err) {
      throw new Error(mapAuthErrorMessage(extractAuthCode(err)), { cause: err });
    }
  }, []);

  const signInWithFacebook = useCallback(async () => {
    const services = getFirebaseServices();
    if (!services) {
      throw new Error('Firebase chưa được cấu hình trong .env.local.');
    }
    try {
      const provider = new FacebookAuthProvider();
      provider.addScope('email');
      const cred = await signInWithPopup(services.auth, provider);
      await ensureUserDocument(services.db, cred.user).catch(() => undefined);
      setAccessModalOpen(false);
    } catch (err) {
      throw new Error(mapAuthErrorMessage(extractAuthCode(err)), { cause: err });
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    const services = getFirebaseServices();
    if (!services) {
      throw new Error('Firebase chưa được cấu hình trong .env.local.');
    }
    try {
      await sendPasswordResetEmail(services.auth, email.trim());
    } catch (err) {
      throw new Error(mapAuthErrorMessage(extractAuthCode(err)), { cause: err });
    }
  }, []);

  const enterDemoRole = useCallback(
    (nextRole: RoleKey) => {
      setDemoSessionActive(true);
      navigate('home', nextRole);
    },
    [navigate]
  );

  const signOutUser = useCallback(async () => {
    stopPlayer();
    stopIntro();
    clearLocalSessionToken();
    const services = getFirebaseServices();
    if (services && services.auth.currentUser) {
      await signOut(services.auth);
    }
    setFirebaseUser(null);
    setDemoSessionActive(false);
    goIntro();
  }, [goIntro, stopIntro, stopPlayer]);

  // Listen to Firebase Auth state, `user_roles/{uid}__{role}`, and realtime `users/{uid}`
  useEffect(() => {
    const services = getFirebaseServices();
    if (!services) return;

    let unsubUserDoc: (() => void) | null = null;
    let cancelled = false;

    const unsubAuth = onAuthStateChanged(services.auth, (fbUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      if (!fbUser) {
        setFirebaseUser(null);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(toAuthUserInfo(fbUser));
      setDemoSessionActive(false);

      // Register / verify session on `user_devices` (`Source.SERVER` check prevents resurrecting revoked session)
      void ensureDeviceSession(services.db, fbUser.uid, false).then((res) => {
        if (cancelled) return;
        if (res.status === 'revoked') {
          clearLocalSessionToken();
          stopPlayer();
          stopIntro();
          void signOut(services.auth);
        }
      }).catch(() => undefined);

      let extraRoles: string[] = [];
      let representedPubId: string | undefined;
      let ownedArtistId: string | undefined;
      let latestUserDoc: AuthUserDoc | null | undefined;
      let hasReceivedUserSnap = false;

      const applyResolvedRole = (resolved: RoleKey) => {
        if (resolved === 'locked') {
          stopPlayer();
          stopIntro();
        }
        if (resolved !== roleRef.current) {
          stopPlayer();
        }
        setRole(resolved);
        setPage((prevPage) => {
          const allowed = allowedPagesForRole(resolved);
          const safe = allowed.includes(prevPage) ? prevPage : 'home';
          if (modeRef.current === 'console' || isStrictFirebaseAuth) {
            setMode('console');
            recordHash(`#${resolved}/${safe}`, false, modeRef.current === 'intro');
          }
          return safe;
        });
        setAuthReady(true);
      };

      void Promise.all([
        fetchUserRoleCodes(services.db, fbUser.uid),
        fetchRepresentedPublisherId(services.db, fbUser.uid),
        fetchOwnedArtistId(services.db, fbUser.uid),
      ]).then(([codes, pubId, artId]) => {
        if (cancelled) return;
        extraRoles = codes;
        representedPubId = pubId;
        ownedArtistId = artId;
        if (pubId || artId) {
          setFirebaseUser((prev) =>
            prev
              ? {
                  ...prev,
                  publisherId: prev.publisherId || pubId,
                  artistId: prev.artistId || artId,
                }
              : prev
          );
        }
        if (hasReceivedUserSnap || codes.length > 0) {
          applyResolvedRole(resolveRoleFromUserDoc(latestUserDoc, Date.now(), extraRoles));
        }
      });

      const userRef = doc(services.db, COLLECTIONS.users, fbUser.uid);
      unsubUserDoc = onSnapshot(
        userRef,
        (snap) => {
          hasReceivedUserSnap = true;
          const docData = snap.exists() ? (snap.data() as AuthUserDoc) : null;
          latestUserDoc = docData;
          const info = toAuthUserInfo(fbUser, docData);
          if (!info.publisherId && representedPubId) info.publisherId = representedPubId;
          if (!info.artistId && ownedArtistId) info.artistId = ownedArtistId;
          setFirebaseUser(info);
          applyResolvedRole(resolveRoleFromUserDoc(docData, Date.now(), extraRoles));
        },
        () => {
          hasReceivedUserSnap = true;
          applyResolvedRole(resolveRoleFromUserDoc(null, Date.now(), extraRoles));
        }
      );
    });

    return () => {
      cancelled = true;
      if (unsubUserDoc) unsubUserDoc();
      unsubAuth();
    };
  }, [recordHash, stopIntro, stopPlayer]);

  const travel = useCallback((delta: -1 | 1) => {
    const steps = routeStepsRef.current;
    const nextIdx = steps.at + delta;
    if (nextIdx >= 0 && nextIdx < steps.pages.length) {
      window.history.go(delta);
    }
  }, []);

  const openAccessModal = useCallback(
    (selected?: RoleKey) => {
      pauseIntro();
      setAccessSelectedRole(selected || role);
      setAccessModalOpen(true);
    },
    [pauseIntro, role]
  );

  const closeAccessModal = useCallback(() => {
    setAccessModalOpen(false);
  }, []);

  useEffect(() => {
    document.body.classList.toggle('console-mode', mode === 'console');
  }, [mode]);

  useEffect(() => {
    document.body.classList.toggle('drawer', drawerOpen && mode === 'console');
  }, [drawerOpen, mode]);

  useEffect(() => {
    if (mode === 'intro') {
      document.title = 'GrandSoniq — Khám phá âm nhạc';
    } else if (role === 'locked' && page !== 'settings') {
      document.title = 'Tài khoản bị khóa — GrandSoniq';
    } else {
      document.title = `${ROLES[role].label} · ${PAGES[page]?.[0] || 'Tổng quan'} — GrandSoniq`;
    }
  }, [mode, page, role]);

  useEffect(() => {
    if (initial.mode === 'console') {
      const hash = `#${initial.role}/${initial.page}`;
      const state = { gsPage: 0 };
      if (window.location.hash !== hash) {
        window.history.pushState(state, '', hash);
      } else {
        window.history.replaceState(state, '', hash);
      }
    }
  }, [initial.mode, initial.page, initial.role]);

  useEffect(() => {
    const onHash = () => {
      const parsed = parseHash();
      if (parsed.mode === 'intro') {
        stopPlayer();
        stopIntro();
        setDrawerOpen(false);
        setAccessModalOpen(false);
        setMode('intro');
      } else {
        stopIntro();
        setAccessModalOpen(false);
        setDrawerOpen(false);
        setMode('console');
        setRole((prevRole) => {
          if (prevRole !== parsed.role) stopPlayer();
          return parsed.role;
        });
        setPage(parsed.page);
        recordHash(`#${parsed.role}/${parsed.page}`, true);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [recordHash, stopIntro, stopPlayer]);

  const canBack = routeSteps.at > 0;
  const canForward = routeSteps.at < routeSteps.pages.length - 1;
  const authMode: 'demo' | 'firebase' =
    demoSessionActive ? 'demo' : firebaseUser || isStrictFirebaseAuth ? 'firebase' : 'demo';
  const activeUserId = firebaseUser?.uid || 'GS-106';
  const activeArtistId = firebaseUser?.artistId || 'a0';
  const activePublisherId = firebaseUser?.publisherId || 'p0';

  const value = useMemo<AuthContextValue>(
    () => ({
      mode,
      role,
      page,
      period,
      filter,
      query,
      curationTab,
      drawerOpen,
      accessModalOpen,
      accessSelectedRole,
      canBack,
      canForward,
      authMode,
      authReady,
      firebaseUser,
      activeUserId,
      activeArtistId,
      activePublisherId,
      setPeriod,
      setFilter,
      setQuery,
      setCurationTab,
      setDrawerOpen,
      openAccessModal,
      closeAccessModal,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signInWithFacebook,
      sendPasswordReset,
      signOutUser,
      enterDemoRole,
      navigate,
      goIntro,
      travel,
    }),
    [
      mode,
      role,
      page,
      period,
      filter,
      query,
      curationTab,
      drawerOpen,
      accessModalOpen,
      accessSelectedRole,
      canBack,
      canForward,
      authMode,
      authReady,
      firebaseUser,
      activeUserId,
      activeArtistId,
      activePublisherId,
      openAccessModal,
      closeAccessModal,
      signInWithEmail,
      signUpWithEmail,
      signInWithGoogle,
      signInWithFacebook,
      sendPasswordReset,
      signOutUser,
      enterDemoRole,
      navigate,
      goIntro,
      travel,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
