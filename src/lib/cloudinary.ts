/**
 * Cấu trúc thư mục Cloudinary đồng bộ 100% với `CloudinaryMediaFolders` bên Android (`CloudinaryImageUploader.kt`).
 */
export const CLOUDINARY_FOLDERS = {
  avatarsUsers: 'grandsoniq/avatars/users',
  avatarsArtists: 'grandsoniq/avatars/artists',
  avatarsPublishers: 'grandsoniq/avatars/publishers',
  avatarsEditors: 'grandsoniq/avatars/editors',
  avatarsAdmins: 'grandsoniq/avatars/admins',
  artistCovers: 'grandsoniq/artists/covers',
  catalogCovers: 'grandsoniq/catalog/covers',
  playlistCovers: 'grandsoniq/playlists',
  banners: 'grandsoniq/banners',
  bannerAttachments: 'grandsoniq/banners/attachments',
  audioTracks: 'grandsoniq/songs',
  canvasVideos: 'grandsoniq/canvas_videos',
} as const;

export const CLOUDINARY_CLOUD_NAME: string =
  (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || 'is5xhlkn').trim();

export const CLOUDINARY_UPLOAD_PRESET: string =
  (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || 'grandsoniq_unsigned').trim();

export type CloudinaryResourceType = 'image' | 'video' | 'raw' | 'auto';

export function resolveCloudinaryResourceType(file: File): CloudinaryResourceType {
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name)) {
    return 'image';
  }
  // Cloudinary xử lý cả audio (.mp3/.m4a/.flac/.wav/.ogg) và video (.mp4/.webm) dưới endpoint `/video/upload`.
  if (
    mime.startsWith('audio/') ||
    mime.startsWith('video/') ||
    mime === 'application/x-flac' ||
    /\.(mp3|m4a|aac|ogg|wav|flac|mp4|webm)$/i.test(name)
  ) {
    return 'video';
  }
  return 'raw';
}

export function resolveCloudinaryFolder(file: File, requestedFolder?: string): string {
  const trimmed = requestedFolder?.trim();
  if (trimmed && trimmed !== 'media') return trimmed;
  const mime = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  if (mime.startsWith('audio/') || mime === 'application/x-flac' || /\.(mp3|m4a|aac|ogg|wav|flac)$/i.test(name)) {
    return CLOUDINARY_FOLDERS.audioTracks;
  }
  if (mime.startsWith('video/') || /\.(mp4|webm)$/i.test(name)) {
    return CLOUDINARY_FOLDERS.canvasVideos;
  }
  if (mime.startsWith('image/') || /\.(png|jpe?g|webp|gif)$/i.test(name)) {
    return CLOUDINARY_FOLDERS.catalogCovers;
  }
  return CLOUDINARY_FOLDERS.bannerAttachments;
}

/**
 * Tải trực tiếp file (ảnh bìa, avatar, audio 128k/320k/FLAC, video Canvas/MV, đính kèm) lên Cloudinary
 * bằng Unsigned Upload Preset — không cần Firebase Storage.
 */
export async function uploadFileToCloudinary(file: File, folder?: string): Promise<string> {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_UPLOAD_PRESET) {
    throw new Error(
      'Chưa cấu hình Cloudinary. Vui lòng thiết lập VITE_CLOUDINARY_CLOUD_NAME và VITE_CLOUDINARY_UPLOAD_PRESET trong .env.local.'
    );
  }

  const resourceType = resolveCloudinaryResourceType(file);
  const targetFolder = resolveCloudinaryFolder(file, folder);
  const endpoint = `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/${resourceType}/upload`;

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  form.append('folder', targetFolder);

  const response = await fetch(endpoint, {
    method: 'POST',
    body: form,
  });

  const payload = (await response.json().catch(() => null)) as {
    secure_url?: string;
    url?: string;
    error?: { message?: string };
  } | null;

  if (!response.ok) {
    const msg = payload?.error?.message || `HTTP ${response.status}`;
    throw new Error(`Tải file "${file.name}" lên Cloudinary thất bại: ${msg}`);
  }

  const url = payload?.secure_url || payload?.url;
  if (!url) {
    throw new Error(`Cloudinary không trả về URL cho file "${file.name}".`);
  }
  return url;
}
