import { isRemoteMediaUrl } from './repositories/converters';
import type { Track } from './types';

export function sampleWave(note: number, duration = 24): Blob {
  const rate = 16000;
  const count = Math.floor(rate * duration);
  const bytes = new ArrayBuffer(44 + count * 2);
  const view = new DataView(bytes);
  const ascii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  const w16 = (offset: number, value: number) => view.setUint16(offset, value, true);
  const w32 = (offset: number, value: number) => view.setUint32(offset, value, true);

  ascii(0, 'RIFF');
  w32(4, 36 + count * 2);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  w32(16, 16);
  w16(20, 1);
  w16(22, 1);
  w32(24, rate);
  w32(28, rate * 2);
  w16(32, 2);
  w16(34, 16);
  ascii(36, 'data');
  w32(40, count * 2);

  const omega = 2 * Math.PI;
  const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
  const roots = [0, -3, 4, 2].map((x) => hz(note + x));
  const arpeggio = [0, 7, 12, 7, 3, 10, 7, 15].map((x) => 2 ** (x / 12));

  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const root = roots[Math.floor(t / 6) % roots.length];
    const pulse = t % 0.75;
    const spread = root * arpeggio[Math.floor(t / 0.75) % 8] * 2;
    const pad =
      0.105 *
      (Math.sin(omega * root * t) +
        0.44 * Math.sin(omega * 1.5 * root * t) +
        0.28 * Math.sin(omega * 1.193 * root * t));
    const melody = 0.099 * Math.sin(omega * spread * pulse) * Math.min(1, pulse * 16) * Math.exp(-pulse * 3.4);
    const fade = Math.min(1, t * 2, (duration - t) * 1.5);
    view.setInt16(44 + i * 2, Math.max(-32767, Math.min(32767, 32767 * (pad + melody) * fade)), true);
  }
  return new Blob([bytes], { type: 'audio/wav' });
}

const sampleURLs = new Map<string, string>();

export function getTrackAudioSource(item: Track, mediaURLs: Map<string, string>): string | undefined {
  const candidate =
    item.audio ||
    item.audioUrls?.high ||
    item.audioUrls?.normal ||
    item.audioUrls?.lossless;
  if (candidate) {
    return isRemoteMediaUrl(candidate) ? candidate : mediaURLs.get(candidate);
  }
  if (!sampleURLs.has(item.id)) {
    sampleURLs.set(item.id, URL.createObjectURL(sampleWave(44 + item.art, 24)));
  }
  return sampleURLs.get(item.id);
}

const dbReady: Promise<IDBDatabase | null> = new Promise((resolve) => {
  if (typeof indexedDB === 'undefined') {
    resolve(null);
    return;
  }
  try {
    const req = indexedDB.open('GrandSoniqConsoleDemo', 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('assets')) {
        req.result.createObjectStore('assets');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  } catch {
    resolve(null);
  }
});

export async function putFiles(files: Array<[string, File]>): Promise<Array<[string, string]>> {
  if (!files.length) return [];
  const db = await dbReady;
  if (!db) throw new Error('Hãy bật bộ nhớ trang web để lưu tệp trên thiết bị.');
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('assets', 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(new Error('Bộ nhớ không đủ để lưu tệp.'));
    for (const [key, file] of files) {
      tx.objectStore('assets').put(file, key);
    }
  });
  return files.map(([key, file]) => [key, URL.createObjectURL(file)]);
}

export async function loadStoredAssets(keys: string[]): Promise<Array<[string, string]>> {
  const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
  const db = await dbReady;
  if (!db || !uniqueKeys.length) return [];
  const entries: Array<[string, string]> = [];
  await Promise.all(
    uniqueKeys.map(
      (key) =>
        new Promise<void>((resolve) => {
          const req = db.transaction('assets').objectStore('assets').get(key);
          req.onsuccess = () => {
            if (req.result) {
              entries.push([key, URL.createObjectURL(req.result)]);
            }
            resolve();
          };
          req.onerror = () => resolve();
        })
    )
  );
  return entries;
}
