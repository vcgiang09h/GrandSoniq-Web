import { norm } from '@/lib/format';
import type { AiMatchedTrack, AiPlaylistFilterSpec, Artist, Track } from '@/lib/types';

const GENRE_KEYWORDS: Array<{ genre: string; aliases: string[] }> = [
  { genre: 'V-Pop', aliases: ['v-pop', 'vpop', 'nhac viet', 'pop viet', 'pop'] },
  { genre: 'Ballad', aliases: ['ballad', 'buon', 'tam trang', 'nhe nhang', 'sau lang', 'mua', 'khuya', 'acoustic'] },
  { genre: 'EDM', aliases: ['edm', 'soi dong', 'tap gym', 'workout', 'chay bo', 'party', 'club', 'remix', 'dance'] },
  { genre: 'Rap', aliases: ['rap', 'hip hop', 'hiphop', 'underground', 'chill rap', 'trap'] },
  { genre: 'Indie', aliases: ['indie', 'lo-fi', 'lofi', 'hoc bai', 'lam viec', 'tap trung', 'focus', 'cafe', 'chill'] },
  { genre: 'R&B', aliases: ['r&b', 'rnb', 'soul', 'smooth', 'dem'] },
];

const MOOD_KEYWORDS: Array<{ mood: string; aliases: string[] }> = [
  { mood: 'Thư giãn', aliases: ['chill', 'thu gian', 'nhe nhang', 'yen binh', 'relax', 'ngu', 'lofi', 'lo-fi', 'cafe'] },
  { mood: 'Sôi động', aliases: ['soi dong', 'nang luong', 'vui', 'party', 'gym', 'tap luyen', 'chay bo', 'quẩy'] },
  { mood: 'Tập trung', aliases: ['tap trung', 'hoc bai', 'lam viec', 'code', 'focus', 'doc sach'] },
  { mood: 'Sâu lắng', aliases: ['buon', 'tam trang', 'dem', 'khuya', 'co don', 'mua', 'nho', 'tinh cam'] },
  { mood: 'Lãng mạn', aliases: ['lang man', 'tinh yeu', 'love', 'ngot ngao', 'hen ho'] },
];

const EXCLUDE_PREFIXES = ['khong ', 'tru ', 'loai ', 'avoid ', 'exclude '];

export const AI_PROMPT_SUGGESTIONS: string[] = [
  'Nhạc chill buổi đêm để tập trung học bài, không EDM',
  'Playlist sôi động chạy bộ buổi sáng, V-Pop và EDM',
  'Ballad buồn nghe lúc trời mưa, nhẹ nhàng sâu lắng',
  'Nhạc quán cafe cuối tuần, Indie và R&B thư giãn',
];

function extractTargetCount(prompt: string): number {
  const match = prompt.match(/(\d{1,2})\s*(?:bài|bai|ca khúc|tracks?|songs?)/i);
  if (match) {
    const val = Number(match[1]);
    if (Number.isFinite(val)) return Math.min(Math.max(val, 3), 20);
  }
  return 8;
}

function extractBpmRange(prompt: string): { bpmMin?: number; bpmMax?: number } {
  const rangeMatch = prompt.match(/(\d{2,3})\s*[-–~]\s*(\d{2,3})\s*bpm/i);
  if (rangeMatch) {
    const a = Number(rangeMatch[1]);
    const b = Number(rangeMatch[2]);
    return { bpmMin: Math.min(a, b), bpmMax: Math.max(a, b) };
  }
  const normalized = norm(prompt);
  if (normalized.includes('chay bo') || normalized.includes('tap gym') || normalized.includes('soi dong')) {
    return { bpmMin: 118, bpmMax: 150 };
  }
  if (normalized.includes('ngu') || normalized.includes('thu gian') || normalized.includes('khuya')) {
    return { bpmMin: 60, bpmMax: 98 };
  }
  return {};
}

function isNegated(normalizedPrompt: string, alias: string): boolean {
  return EXCLUDE_PREFIXES.some((prefix) => normalizedPrompt.includes(`${prefix}${alias}`));
}

/**
 * Bộ phân tích câu mô tả tự nhiên thành bộ lọc có cấu trúc (mirror từ `AiPlaylistPromptFallback.kt` của Android).
 * Chạy 100% cục bộ để không phụ thuộc backend và đảm bảo bài hát trả về đều tồn tại thật trong kho.
 */
export function parseAiPlaylistPrompt(prompt: string, artists: Artist[]): AiPlaylistFilterSpec {
  const cleanPrompt = prompt.trim();
  const n = norm(cleanPrompt);

  const includeGenres: string[] = [];
  const excludeGenres: string[] = [];
  for (const g of GENRE_KEYWORDS) {
    const matched = g.aliases.some((alias) => n.includes(alias));
    if (!matched) continue;
    if (g.aliases.some((alias) => isNegated(n, alias))) {
      excludeGenres.push(g.genre);
    } else if (!includeGenres.includes(g.genre)) {
      includeGenres.push(g.genre);
    }
  }

  const includeMoods: string[] = [];
  const excludeMoods: string[] = [];
  for (const m of MOOD_KEYWORDS) {
    const matched = m.aliases.some((alias) => n.includes(alias));
    if (!matched) continue;
    if (m.aliases.some((alias) => isNegated(n, alias))) {
      excludeMoods.push(m.mood);
    } else if (!includeMoods.includes(m.mood)) {
      includeMoods.push(m.mood);
    }
  }

  const includeArtistNames: string[] = [];
  for (const a of artists) {
    const na = norm(a.name);
    if (na.length >= 2 && n.includes(na)) {
      includeArtistNames.push(a.name);
    }
  }

  const includeKeywords = n
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !['nhac', 'playlist', 'nghe', 'nhung', 'khong', 'trong', 'hoac'].includes(w))
    .slice(0, 6);

  const { bpmMin, bpmMax } = extractBpmRange(cleanPrompt);
  const titleMood = includeMoods[0] || includeGenres[0] || 'Theo tâm trạng';
  const suggestedTitle =
    cleanPrompt.length <= 36
      ? `AI Mix · ${cleanPrompt}`
      : `AI Mix · ${titleMood}${includeGenres[0] && includeGenres[0] !== titleMood ? ` ${includeGenres[0]}` : ''}`;

  const descParts: string[] = [];
  if (includeGenres.length) descParts.push(`Thể loại: ${includeGenres.join(', ')}`);
  if (includeMoods.length) descParts.push(`Tâm trạng: ${includeMoods.join(', ')}`);
  if (bpmMin || bpmMax) descParts.push(`BPM: ${bpmMin ?? 60}–${bpmMax ?? 180}`);
  if (excludeGenres.length) descParts.push(`Loại trừ: ${excludeGenres.join(', ')}`);

  return {
    suggestedTitle,
    suggestedDescription: descParts.length ? descParts.join(' · ') : 'Tuyển chọn từ kho nhạc GrandSoniq theo yêu cầu của bạn.',
    includeGenres,
    excludeGenres,
    includeMoods,
    excludeMoods,
    includeKeywords,
    includeArtistNames,
    bpmMin,
    bpmMax,
    targetCount: extractTargetCount(cleanPrompt),
  };
}

/**
 * So khớp bài hát thật trong kho nhạc dựa trên `AiPlaylistFilterSpec` (mirror từ `AiPlaylistCandidateMatcher.kt`).
 */
export function matchTracksForFilter(
  filter: AiPlaylistFilterSpec,
  tracks: Track[],
  resolveArtistName: (t: Track) => string
): AiMatchedTrack[] {
  const candidates = tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát');
  const excludedGenreSet = new Set(filter.excludeGenres.map((g) => norm(g)));

  const scored: AiMatchedTrack[] = [];

  for (const track of candidates) {
    const tGenre = norm(track.genre || '');
    if (excludedGenreSet.has(tGenre)) continue;

    const artistText = norm(resolveArtistName(track));
    const titleText = norm(track.name);
    const haystack = `${titleText} ${artistText} ${tGenre} ${norm(track.lyrics || '')}`;

    let score = 0;
    const reasons: string[] = [];

    const genreMatch = filter.includeGenres.some((g) => tGenre.includes(norm(g)));
    if (genreMatch) {
      score += 40;
      reasons.push(`Đúng thể loại ${track.genre}`);
    }

    const artistMatch = filter.includeArtistNames.some((name) => artistText.includes(norm(name)));
    if (artistMatch) {
      score += 45;
      reasons.push(`Có nghệ sĩ ${resolveArtistName(track)}`);
    }

    const kwHits = filter.includeKeywords.filter((kw) => haystack.includes(kw));
    if (kwHits.length > 0) {
      score += Math.min(kwHits.length * 14, 30);
      reasons.push(`Khớp từ khóa "${kwHits[0]}"`);
    }

    if (filter.includeMoods.length > 0) {
      const hasMoodSignal =
        (filter.includeMoods.includes('Sôi động') && (tGenre.includes('edm') || tGenre.includes('rap') || tGenre.includes('pop'))) ||
        (filter.includeMoods.includes('Thư giãn') && (tGenre.includes('indie') || tGenre.includes('ballad') || tGenre.includes('r&b'))) ||
        (filter.includeMoods.includes('Tập trung') && (tGenre.includes('indie') || tGenre.includes('ballad') || tGenre.includes('r&b'))) ||
        (filter.includeMoods.includes('Sâu lắng') && (tGenre.includes('ballad') || tGenre.includes('r&b') || tGenre.includes('indie'))) ||
        (filter.includeMoods.includes('Lãng mạn') && (tGenre.includes('ballad') || tGenre.includes('pop') || tGenre.includes('r&b')));
      if (hasMoodSignal) {
        score += 22;
        reasons.push(`Hợp mood ${filter.includeMoods[0]}`);
      }
    }

    // Cộng điểm nhẹ theo độ phổ biến thực tế
    const popBoost = Math.min(Math.floor(Math.log10(Math.max(track.plays, 10)) * 3), 12);
    score += popBoost;

    if (reasons.length > 0) {
      scored.push({
        track,
        score,
        level: genreMatch || artistMatch ? 'EXACT' : 'RELAXED',
        reasons,
      });
    } else {
      scored.push({
        track,
        score: popBoost,
        level: 'RELAXED',
        reasons: ['Gợi ý vibe tương đồng từ kho nhạc'],
      });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.track.plays - a.track.plays);
  return scored.slice(0, filter.targetCount);
}
