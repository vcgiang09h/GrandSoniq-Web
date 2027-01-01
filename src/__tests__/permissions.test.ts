import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GUEST_PREVIEW_SECONDS,
  DEFAULT_PLANS,
  NAVIGATION,
  ROLE_KEYS,
  accessSummary,
  allowedPagesForRole,
  canModerateRole,
  capPreviewDuration,
  checkPerm,
  clampPreviewSeekSeconds,
  resolveGuestPreviewSeconds,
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

  it('defaults guest preview to 15s, honors longer DB tiers, and caps seek/duration', () => {
    expect(DEFAULT_GUEST_PREVIEW_SECONDS).toBe(15);
    expect(DEFAULT_PLANS[0].preview).toBe(15);
    expect(resolveGuestPreviewSeconds(undefined)).toBe(15);
    expect(resolveGuestPreviewSeconds([{ name: 'Khách', preview: 10, ai: 0, quality: '128 kbps' }])).toBe(15);
    expect(resolveGuestPreviewSeconds([{ name: 'Khách', preview: 45, ai: 0, quality: '128 kbps' }])).toBe(45);

    const longerPlans = [{ name: 'Khách', preview: 45, ai: 0, quality: '128 kbps' }, ...DEFAULT_PLANS.slice(1)];
    expect(checkPerm('STREAM_FULL_TRACK', 'guest').msg).toContain('15');
    expect(checkPerm('STREAM_FULL_TRACK', 'guest', longerPlans).msg).toContain('45');

    expect(capPreviewDuration(180, true)).toBe(15);
    expect(capPreviewDuration(180, true, longerPlans)).toBe(45);
    expect(capPreviewDuration(12, true)).toBe(12);
    expect(capPreviewDuration(180, false)).toBe(180);

    expect(clampPreviewSeekSeconds(25, true)).toEqual({ seconds: 14.9, clamped: true, limit: 15 });
    expect(clampPreviewSeekSeconds(10, true)).toEqual({ seconds: 10, clamped: false, limit: 15 });
    expect(clampPreviewSeekSeconds(25, true, longerPlans)).toEqual({ seconds: 25, clamped: false, limit: 45 });
    expect(clampPreviewSeekSeconds(60, false)).toEqual({ seconds: 60, clamped: false, limit: 15 });
  });

  it('grants moderation/miniplayer-close capability to both admin and editor', () => {
    expect(canModerateRole('admin')).toBe(true);
    expect(canModerateRole('editor')).toBe(true);
    expect(canModerateRole('artist')).toBe(false);
    expect(canModerateRole('publisher')).toBe(false);
    expect(canModerateRole('free')).toBe(false);
  });
});
