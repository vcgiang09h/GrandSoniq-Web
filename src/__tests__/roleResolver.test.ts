import { Timestamp } from 'firebase/firestore';
import { describe, expect, it } from 'vitest';
import { mapAuthErrorMessage, resolveRoleFromUserDoc } from '@/auth/roleResolver';

describe('firebase auth role resolver', () => {
  it('prioritizes locked status over admin roles and premium tier', () => {
    expect(resolveRoleFromUserDoc({ locked: true, role: 'admin', tier: 'Premium' })).toBe('locked');
    expect(resolveRoleFromUserDoc({ account_status: 'locked', admin_roles: ['admin'] })).toBe('locked');
    expect(resolveRoleFromUserDoc({ locked: true, role: 'listener', tier: 'Free' })).toBe('locked');
  });

  it('keeps staff roles intact when not locked', () => {
    expect(resolveRoleFromUserDoc({ role: 'admin', locked: false, tier: 'Free' })).toBe('admin');
    expect(resolveRoleFromUserDoc({ admin_roles: ['editor'], account_status: 'active' })).toBe('editor');
    expect(resolveRoleFromUserDoc({ admin_roles: ['artist'], managed_artist_ids: ['art_son_tung_m_tp'], account_status: 'active' })).toBe('artist');
    expect(resolveRoleFromUserDoc({ admin_roles: ['artist'], managed_artist_ids: ['art_den'], account_status: 'active' })).toBe('artist');
    expect(resolveRoleFromUserDoc({ role: 'editor', locked: false, tier: 'Free' })).toBe('editor');
    expect(resolveRoleFromUserDoc({ role: 'publisher', locked: false, tier: 'Free' })).toBe('publisher');
    expect(resolveRoleFromUserDoc({ role: 'artist', locked: false, tier: 'Free' })).toBe('artist');
    expect(resolveRoleFromUserDoc(null, Date.now(), ['admin'])).toBe('admin');
  });

  it('resolves listener tier including expired premium subscriptions', () => {
    const now = 1735344000000;
    expect(resolveRoleFromUserDoc(null, now)).toBe('free');
    expect(resolveRoleFromUserDoc({ role: 'listener', tier: 'Free' }, now)).toBe('free');
    expect(resolveRoleFromUserDoc({ role: 'listener', tier: 'Premium' }, now)).toBe('premium');
    expect(resolveRoleFromUserDoc({ role: 'listener', isPremium: true, premiumUntil: Timestamp.fromMillis(now + 60_000) }, now)).toBe('premium');
    expect(resolveRoleFromUserDoc({ role: 'listener', is_premium: true, premium_until: Timestamp.fromMillis(now - 1000) }, now)).toBe('expired');
    expect(resolveRoleFromUserDoc({ role: 'listener', tier: 'Premium', subscriptionEndAt: now + 60_000 }, now)).toBe('premium');
    expect(resolveRoleFromUserDoc({ role: 'listener', tier: 'Premium', subscriptionEndAt: now - 1000 }, now)).toBe('expired');
    expect(
      resolveRoleFromUserDoc({ role: 'listener', tier: 'Premium', subscriptionEndAt: Timestamp.fromMillis(now - 1000) }, now)
    ).toBe('expired');
  });

  it('maps Firebase Auth error codes to Vietnamese messages', () => {
    expect(mapAuthErrorMessage('auth/invalid-credential')).toContain('không đúng');
    expect(mapAuthErrorMessage('auth/invalid-email')).toContain('email');
    expect(mapAuthErrorMessage('auth/too-many-requests')).toContain('quá nhiều');
    expect(mapAuthErrorMessage('auth/popup-closed-by-user')).toContain('đóng cửa sổ');
    expect(mapAuthErrorMessage('auth/account-exists-with-different-credential')).toContain('Google / Facebook / Email');
    expect(mapAuthErrorMessage('auth/email-already-in-use')).toContain('đã được đăng ký');
    expect(mapAuthErrorMessage('auth/unknown-code')).toContain('không thành công');
  });
});
