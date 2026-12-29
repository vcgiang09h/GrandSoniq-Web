/**
 * Chuẩn hóa mã phòng Live Jam đồng bộ với `LiveJamRoomCode` trong `SocialCollabModels.kt` của Android:
 * Chữ cái đầu của tên chủ phòng (bỏ dấu tiếng Việt) + 6 chữ số, ví dụ `T482913`.
 */
const CODE_PATTERN = /^[A-Za-z]\d{6}$/;

export function isLiveJamCode(value: string): boolean {
  return CODE_PATTERN.test(value);
}

export function prefixForHostName(name: string): string {
  const normalized = name
    .toUpperCase()
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const first = normalized.split('').find((ch) => ch >= 'A' && ch <= 'Z');
  return first || 'U';
}

export function generateLiveJamCode(hostName: string, seedText = ''): string {
  const prefix = prefixForHostName(hostName);
  if (seedText) {
    let hash = 0;
    for (let i = 0; i < seedText.length; i++) {
      hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
    }
    return `${prefix}${String(hash % 1_000_000).padStart(6, '0')}`;
  }
  const num = Math.floor(Math.random() * 1_000_000);
  return `${prefix}${String(num).padStart(6, '0')}`;
}

export function normalizeLiveJamCode(raw: string): string {
  const cleaned = raw
    .trim()
    .split('/')
    .pop()!
    .replace(/[\s·-]/g, '');
  return isLiveJamCode(cleaned) ? cleaned.toUpperCase() : cleaned;
}
