import { describe, expect, it } from 'vitest';
import {
  accessSummary,
  allowedPagesForRole,
  checkPerm,
  NAVIGATION,
  ROLE_KEYS,
} from '@/auth/permissions';

describe('permissions & RBAC matrix', () => {
  it('defines all 9 roles with valid navigation menus', () => {
    expect(ROLE_KEYS).toEqual([
      'guest',
      'free',
      'premium',
      'artist',
      'publisher',
      'editor',
      'admin',
      'expired',
      'locked',
    ]);
    for (const role of ROLE_KEYS) {
      expect(NAVIGATION[role].length).toBeGreaterThan(0);
    }
    expect(allowedPagesForRole('guest')).toContain('top');
    expect(allowedPagesForRole('free')).toContain('top');
    expect(allowedPagesForRole('premium')).toContain('top');
    expect(allowedPagesForRole('artist')).toContain('top');
    expect(allowedPagesForRole('publisher')).toContain('top');
    expect(allowedPagesForRole('admin')).toContain('top');
    expect(allowedPagesForRole('admin')).toContain('artists');
    expect(NAVIGATION.publisher.flatMap((g) => g.items)).not.toContain('top');
    expect(NAVIGATION.admin.flatMap((g) => g.items)).not.toContain('top');
    expect(NAVIGATION.admin.flatMap((g) => g.items)).toContain('artists');
    expect(allowedPagesForRole('locked')).not.toContain('top');
  });

  it('enforces tier computation and lock status in accessSummary', () => {
    expect(accessSummary('guest').effectiveTier).toBe('free');
    expect(accessSummary('free').effectiveTier).toBe('free');
    expect(accessSummary('premium').effectiveTier).toBe('premium');
    expect(accessSummary('expired').effectiveTier).toBe('free');
    expect(accessSummary('expired').isExpired).toBe(true);
    expect(accessSummary('locked').isLocked).toBe(true);
    expect(accessSummary('artist').effectiveTier).toBe('premium');
    expect(accessSummary('artist').workspaceMode).toBe('ARTIST');
    expect(accessSummary('artist').isRestrictedFriendsLiveJam).toBe(true);
    expect(accessSummary('publisher').effectiveTier).toBe('premium');
    expect(accessSummary('publisher').workspaceMode).toBe('PUBLISHER');
    expect(accessSummary('publisher').isRestrictedDiscoveryLibrary).toBe(true);
    expect(accessSummary('editor').effectiveTier).toBe('premium');
    expect(accessSummary('editor').workspaceMode).toBe('EDITOR');
    expect(accessSummary('editor').isRestrictedSocial).toBe(true);
    expect(accessSummary('editor').isRestrictedFriendsLiveJam).toBe(true);
    expect(accessSummary('admin').isAdminOnly).toBe(true);
    expect(accessSummary('admin').workspaceMode).toBe('ADMIN');
    expect(accessSummary('admin').isRestrictedSocial).toBe(true);
    expect(accessSummary('admin').isRestrictedFriendsLiveJam).toBe(true);
    expect(accessSummary('admin').isRestrictedDiscoveryLibrary).toBe(true);
  });

  it('denies all actions for locked accounts', () => {
    const perms = ['BROWSE_CATALOG', 'STREAM_FULL_TRACK', 'MANAGE_PERSONAL_LIBRARY', 'ADMIN_USERS'];
    for (const perm of perms) {
      const res = checkPerm(perm, 'locked');
      expect(res.ok).toBe(false);
      expect(res.reason).toBe('ACCOUNT_LOCKED');
    }
  });

  it('gates role-specific operations properly across all 8 roles', () => {
    expect(checkPerm('STREAM_PREVIEW_30S', 'guest').ok).toBe(true);
    expect(checkPerm('STREAM_FULL_TRACK', 'guest').ok).toBe(false);
    expect(checkPerm('STREAM_HIGH_QUALITY', 'free').ok).toBe(false);
    expect(checkPerm('STREAM_LOSSLESS', 'premium').ok).toBe(true);
    expect(checkPerm('BROWSE_CATALOG', 'admin').ok).toBe(true);
    expect(checkPerm('STREAM_PREVIEW_30S', 'admin').ok).toBe(true);
    expect(checkPerm('STREAM_FULL_TRACK', 'admin').ok).toBe(true);
    expect(checkPerm('STREAM_LOSSLESS', 'artist').ok).toBe(true);
    expect(checkPerm('JOIN_LIVE_JAM', 'artist').ok).toBe(false);
    expect(checkPerm('JOIN_LIVE_JAM', 'editor').ok).toBe(false);
    expect(checkPerm('JOIN_LIVE_JAM', 'admin').ok).toBe(true);
    expect(checkPerm('SOCIAL_INTERACT', 'editor').ok).toBe(false);
    expect(checkPerm('SOCIAL_INTERACT', 'publisher').ok).toBe(true);
    expect(checkPerm('MANAGE_PERSONAL_LIBRARY', 'artist').ok).toBe(false);
    expect(checkPerm('MANAGE_PERSONAL_LIBRARY', 'publisher').ok).toBe(false);
    expect(checkPerm('MANAGE_PERSONAL_LIBRARY', 'editor').ok).toBe(false);
    expect(checkPerm('CREATE_LIVE_JAM', 'free').ok).toBe(false);
    expect(checkPerm('CREATE_LIVE_JAM', 'premium').ok).toBe(true);
    expect(checkPerm('CREATE_LIVE_JAM', 'admin').ok).toBe(false);
    expect(checkPerm('SUBMIT_ARTIST_CONTENT', 'artist').ok).toBe(true);
    expect(checkPerm('SUBMIT_ARTIST_CONTENT', 'publisher').ok).toBe(false);
    expect(checkPerm('MANAGE_PUBLISHER_CONTENT', 'publisher').ok).toBe(true);
    expect(checkPerm('REVIEW_SUBMISSIONS', 'editor').ok).toBe(true);
    expect(checkPerm('REVIEW_SUBMISSIONS', 'artist').ok).toBe(false);
    expect(checkPerm('MANAGE_USERS', 'admin').ok).toBe(true);
    expect(checkPerm('MANAGE_USERS', 'editor').ok).toBe(false);
  });
});
