import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { firebaseConfig, useFirebaseEmulator } from '@/lib/firebase';
import { COLLECTIONS } from '@/lib/repositories/converters';
import { normalizeGenreSlug } from '@/lib/trend';

export type CreatableAccountRole = 'listener' | 'artist' | 'publisher' | 'editor';

export interface CreateAccountInput {
  role: CreatableAccountRole;
  displayName: string;
  email: string;
  password: string;
  tier?: 'free' | 'premium';
  // Artist options
  existingArtistId?: string;
  artistName?: string;
  artistBio?: string;
  artistVerified?: boolean;
  // Publisher options
  existingPublisherId?: string;
  publisherName?: string;
  publisherVerified?: boolean;
}

function mapCreateError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  if (code === 'auth/email-already-in-use') {
    return 'Email này đã được sử dụng trên Firebase Auth.';
  }
  if (code === 'auth/invalid-email') {
    return 'Địa chỉ email không hợp lệ.';
  }
  if (code === 'auth/weak-password') {
    return 'Mật khẩu quá yếu (cần ít nhất 6 ký tự).';
  }
  if (code === 'permission-denied') {
    return 'Bạn không có quyền quản trị để tạo tài khoản (Firestore Rules).';
  }
  return err instanceof Error ? err.message : 'Không thể tạo tài khoản mới.';
}

/**
 * Tạo tài khoản Firebase Auth thật bằng secondary app (KHÔNG làm đăng xuất Admin hiện tại),
 * sau đó ghi đầy đủ document `snake_case` lên Firestore bằng quyền Admin chính.
 */
export async function adminCreateAccount(
  primaryDb: Firestore,
  adminUid: string,
  adminName: string,
  input: CreateAccountInput
): Promise<{ uid: string; linkedId?: string }> {
  const cleanName = input.displayName.trim();
  const cleanEmail = input.email.trim().toLowerCase();
  if (!cleanName || !cleanEmail || input.password.length < 6) {
    throw new Error('Vui lòng nhập đầy đủ họ tên, email và mật khẩu (>= 6 ký tự).');
  }

  const secondaryName = `grandsoniq-admin-create-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryName);
  const secondaryAuth = getAuth(secondaryApp);
  if (useFirebaseEmulator) {
    connectAuthEmulator(secondaryAuth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }

  let newUid: string;
  try {
    const cred = await createUserWithEmailAndPassword(secondaryAuth, cleanEmail, input.password);
    newUid = cred.user.uid;
    try {
      await updateProfile(cred.user, { displayName: cleanName });
    } catch {
      // Non-fatal
    }
  } catch (err) {
    throw new Error(mapCreateError(err), { cause: err });
  } finally {
    try {
      await signOut(secondaryAuth);
    } catch {
      // Ignore cleanup error
    }
    try {
      await deleteApp(secondaryApp);
    } catch {
      // Ignore cleanup error
    }
  }

  try {
    const batch = writeBatch(primaryDb);
    const tierVal = input.role === 'listener' && input.tier === 'premium' ? 'premium' : 'free';
    let linkedId: string | undefined;

    if (input.role === 'artist') {
      const targetArtistName = (input.artistName?.trim() || cleanName).trim();
      if (input.existingArtistId) {
        linkedId = input.existingArtistId;
        batch.update(doc(primaryDb, COLLECTIONS.artists, linkedId), {
          owner_uid: newUid,
          updated_at: serverTimestamp(),
        });
      } else {
        const slug = normalizeGenreSlug(targetArtistName) || newUid.slice(0, 8);
        linkedId = `art_${slug}_${Date.now().toString(36).slice(-4)}`;
        batch.set(doc(primaryDb, COLLECTIONS.artists, linkedId), {
          id: linkedId,
          name: targetArtistName,
          name_lowercase: targetArtistName.toLowerCase(),
          bio: input.artistBio?.trim() || '',
          avatar_url: null,
          cover_url: null,
          is_verified: Boolean(input.artistVerified),
          follower_count: 0,
          owner_uid: newUid,
          updated_at: serverTimestamp(),
        });
      }

      batch.set(doc(primaryDb, COLLECTIONS.users, newUid), {
        uid: newUid,
        display_name: cleanName,
        email: cleanEmail,
        email_verified: false,
        listening_tier: 'free',
        account_status: 'active',
        lock_reason: '',
        managed_artist_ids: [linkedId],
        created_at: serverTimestamp(),
      });

      batch.set(doc(primaryDb, COLLECTIONS.userRoles, `${newUid}__artist`), {
        user_id: newUid,
        role_code: 'artist',
        granted_by: adminUid,
        granted_at: serverTimestamp(),
      });
    } else if (input.role === 'publisher') {
      const targetPubName = (input.publisherName?.trim() || cleanName).trim();
      if (input.existingPublisherId) {
        linkedId = input.existingPublisherId;
        batch.update(doc(primaryDb, COLLECTIONS.publishers, linkedId), {
          representative_uid: newUid,
          representative_name: cleanName,
        });
      } else {
        const slug = normalizeGenreSlug(targetPubName) || newUid.slice(0, 8);
        linkedId = `pub_${slug}_${Date.now().toString(36).slice(-4)}`;
        batch.set(doc(primaryDb, COLLECTIONS.publishers, linkedId), {
          id: linkedId,
          name: targetPubName,
          representative_uid: newUid,
          representative_name: cleanName,
          status: 'active',
          is_verified: Boolean(input.publisherVerified),
          created_at: serverTimestamp(),
        });
      }

      batch.set(doc(primaryDb, COLLECTIONS.users, newUid), {
        uid: newUid,
        display_name: cleanName,
        email: cleanEmail,
        email_verified: false,
        listening_tier: 'free',
        account_status: 'active',
        lock_reason: '',
        publisher_id: linkedId,
        created_at: serverTimestamp(),
      });

      batch.set(doc(primaryDb, COLLECTIONS.userRoles, `${newUid}__publisher`), {
        user_id: newUid,
        role_code: 'publisher',
        granted_by: adminUid,
        granted_at: serverTimestamp(),
      });
    } else if (input.role === 'editor') {
      batch.set(doc(primaryDb, COLLECTIONS.users, newUid), {
        uid: newUid,
        display_name: cleanName,
        email: cleanEmail,
        email_verified: false,
        listening_tier: 'free',
        account_status: 'active',
        lock_reason: '',
        created_at: serverTimestamp(),
      });

      batch.set(doc(primaryDb, COLLECTIONS.userRoles, `${newUid}__editor`), {
        user_id: newUid,
        role_code: 'editor',
        granted_by: adminUid,
        granted_at: serverTimestamp(),
      });
    } else {
      batch.set(doc(primaryDb, COLLECTIONS.users, newUid), {
        uid: newUid,
        display_name: cleanName,
        email: cleanEmail,
        email_verified: false,
        listening_tier: tierVal,
        account_status: 'active',
        lock_reason: '',
        created_at: serverTimestamp(),
      });
    }

    batch.set(doc(collection(primaryDb, COLLECTIONS.auditLogs)), {
      actor_uid: adminUid,
      actor_name: adminName,
      action: 'Tạo tài khoản',
      target_name: `${cleanName} (${cleanEmail})`,
      note:
        input.role === 'artist'
          ? `Vai trò Nghệ sĩ · ${linkedId || ''}`
          : input.role === 'publisher'
            ? `Vai trò Nhà phát hành · ${linkedId || ''}`
            : input.role === 'editor'
              ? 'Vai trò Biên tập viên'
              : `Người nghe · ${tierVal}`,
      created_at: serverTimestamp(),
    });

    await batch.commit();
    return { uid: newUid, linkedId };
  } catch (err) {
    throw new Error(mapCreateError(err), { cause: err });
  }
}
