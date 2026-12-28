import { createContext, useContext } from 'react';
import type { PageKey, RoleKey } from '@/lib/types';

export interface FirebaseAuthUserInfo {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  providerIds: string[];
  artistId?: string;
  publisherId?: string;
}

export interface AuthContextValue {
  mode: 'intro' | 'console';
  role: RoleKey;
  page: PageKey;
  period: 7 | 28 | 90;
  filter: string;
  query: string;
  curationTab: 'lists' | 'ranking';
  drawerOpen: boolean;
  accessModalOpen: boolean;
  accessSelectedRole: RoleKey | undefined;
  canBack: boolean;
  canForward: boolean;
  authMode: 'demo' | 'firebase';
  authReady: boolean;
  firebaseUser: FirebaseAuthUserInfo | null;
  activeUserId: string;
  activeArtistId: string;
  activePublisherId: string;
  setPeriod: (p: 7 | 28 | 90) => void;
  setFilter: (f: string) => void;
  setQuery: (q: string) => void;
  setCurationTab: (tab: 'lists' | 'ranking') => void;
  setDrawerOpen: (open: boolean) => void;
  openAccessModal: (selected?: RoleKey) => void;
  closeAccessModal: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithFacebook: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOutUser: () => Promise<void>;
  enterDemoRole: (nextRole: RoleKey) => void;
  navigate: (nextPage: PageKey, nextRole?: RoleKey, fromHistory?: boolean) => void;
  goIntro: () => void;
  travel: (delta: -1 | 1) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
