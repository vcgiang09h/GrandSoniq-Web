import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  collection,
  connectFirestoreEmulator,
  doc,
  getFirestore,
  writeBatch,
  type DocumentData,
  type Firestore,
} from 'firebase/firestore';
import {
  COLLECTIONS,
  DISCOVERY_DOC_ID,
  artistConverter,
  artistReportConverter,
  auditEntryConverter,
  companyConverter,
  discoveryConfigConverter,
  editorialListConverter,
  exportLogConverter,
  genreConverter,
  homeBannerConverter,
  listeningRoomConverter,
  orderConverter,
  reportConverter,
  subscriptionConverter,
  trackConverter,
  userConverter,
  userPlaylistConverter,
} from '../src/lib/repositories/converters';
import { initialData } from '../src/lib/seedData';
import type { DemoState } from '../src/lib/types';

interface WriteOp {
  path: string[];
  data: DocumentData;
}

const MAX_BATCH_OPS = 400;

function chunk<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    groups.push(items.slice(i, i + size));
  }
  return groups;
}

function buildSeedOps(seed: DemoState): WriteOp[] {
  const ops: WriteOp[] = [];

  for (const a of seed.artists) {
    ops.push({ path: [COLLECTIONS.artists, a.id], data: artistConverter.toFirestore(a) });
  }
  for (const c of seed.companies) {
    ops.push({ path: [COLLECTIONS.companies, c.id], data: companyConverter.toFirestore(c) });
  }
  for (const g of seed.genres) {
    ops.push({ path: [COLLECTIONS.genres, g.id], data: genreConverter.toFirestore(g) });
  }
  for (const t of seed.tracks) {
    ops.push({ path: [COLLECTIONS.tracks, t.id], data: trackConverter.toFirestore(t) });
  }
  for (const u of seed.users) {
    const data = userConverter.toFirestore(u);
    if (u.role === 'artist') data.artistId = 'a0';
    if (u.role === 'publisher') data.publisherId = 'p0';
    ops.push({ path: [COLLECTIONS.users, u.id], data });
  }
  // Attach sample personal playlists to the demo listener account (GS-101)
  for (const pl of seed.userPlaylists) {
    ops.push({
      path: [COLLECTIONS.users, 'GS-101', COLLECTIONS.userPlaylists, pl.id],
      data: userPlaylistConverter.toFirestore(pl),
    });
  }
  for (const r of seed.reports) {
    ops.push({ path: [COLLECTIONS.reports, r.id], data: reportConverter.toFirestore(r) });
  }
  for (const ar of seed.artistReports) {
    ops.push({ path: [COLLECTIONS.artistReports, ar.id], data: artistReportConverter.toFirestore(ar) });
  }
  for (const list of seed.lists) {
    ops.push({ path: [COLLECTIONS.editorialLists, list.id], data: editorialListConverter.toFirestore(list) });
  }
  for (const banner of seed.banners) {
    ops.push({ path: [COLLECTIONS.homeBanners, banner.id], data: homeBannerConverter.toFirestore(banner) });
  }
  for (const room of seed.rooms) {
    ops.push({ path: [COLLECTIONS.listeningRooms, room.id], data: listeningRoomConverter.toFirestore(room) });
  }
  for (const order of seed.orders) {
    ops.push({ path: [COLLECTIONS.orders, order.id], data: orderConverter.toFirestore(order) });
  }
  for (const sub of seed.subscriptions) {
    ops.push({ path: [COLLECTIONS.subscriptions, sub.id], data: subscriptionConverter.toFirestore(sub) });
  }
  for (const exp of seed.exports) {
    ops.push({ path: [COLLECTIONS.exportLogs, exp.id], data: exportLogConverter.toFirestore(exp) });
  }
  seed.audit.forEach((entry, idx) => {
    ops.push({
      path: [COLLECTIONS.auditLogs, `seed_audit_${String(idx + 1).padStart(3, '0')}`],
      data: auditEntryConverter.toFirestore(entry),
    });
  });

  ops.push({
    path: [COLLECTIONS.config, DISCOVERY_DOC_ID],
    data: discoveryConfigConverter.toFirestore({
      spotlight: seed.spotlight,
      ranking: seed.ranking,
      plans: seed.plans,
    }),
  });

  return ops;
}

async function commitOps(db: Firestore, ops: WriteOp[]): Promise<void> {
  const groups = chunk(ops, MAX_BATCH_OPS);
  for (const group of groups) {
    const batch = writeBatch(db);
    for (const op of group) {
      const ref =
        op.path.length === 2
          ? doc(db, op.path[0], op.path[1])
          : doc(collection(db, op.path[0], ...op.path.slice(1, -1)), op.path[op.path.length - 1]);
      batch.set(ref, op.data, { merge: true });
    }
    await batch.commit();
  }
}

async function main(): Promise<void> {
  const useEmulator = process.env.VITE_USE_FIREBASE_EMULATOR !== 'false';
  const allowProd = process.env.ALLOW_PROD_SEED === 'true';

  if (!useEmulator && !allowProd) {
    throw new Error(
      'Từ chối seed lên Firestore thật để đảm bảo an toàn. Bật Emulator (mặc định) hoặc đặt ALLOW_PROD_SEED=true nếu bạn chắc chắn muốn seed production.'
    );
  }

  const projectId = process.env.VITE_FIREBASE_PROJECT_ID || 'grandsoniq-demo';
  const app =
    getApps().length > 0
      ? getApp()
      : initializeApp({
          apiKey: process.env.VITE_FIREBASE_API_KEY || 'demo-api-key',
          authDomain: process.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
          projectId,
        });

  const db = getFirestore(app);
  if (useEmulator) {
    const host = process.env.FIRESTORE_EMULATOR_HOST?.split(':')[0] || '127.0.0.1';
    const port = Number(process.env.FIRESTORE_EMULATOR_HOST?.split(':')[1] || 8080);
    connectFirestoreEmulator(db, host, port);
    console.log(`[seed] Đã kết nối Firestore Emulator tại ${host}:${port} (project: ${projectId})`);
  } else {
    console.log(`[seed] CẢNH BÁO: Đang seed trực tiếp lên project Firestore "${projectId}"`);
  }

  const ops = buildSeedOps(initialData());
  await commitOps(db, ops);
  console.log(`[seed] Hoàn tất ghi ${ops.length} documents từ initialData().`);
}

main().catch((err) => {
  console.error('[seed] Lỗi khi seed dữ liệu:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
