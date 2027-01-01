import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { accessSummary, DEFAULT_PLANS } from '@/auth/permissions';
import { Artwork } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { EmptyState, PageHeader, SectionBlock, TierPill } from '@/components/StatusTag';
import { AI_PROMPT_SUGGESTIONS, matchTracksForFilter, parseAiPlaylistPrompt } from '@/features/ai/aiMatcher';
import { useOptionalOpenDetail } from '@/features/detail/detailNavContext';
import { formatTime } from '@/lib/format';
import { resolveGenreEntry, toGenreDetailTarget } from '@/lib/genres';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import type { AiMatchedTrack, AiPlaylistFilterSpec } from '@/lib/types';

interface AiUsageState {
  dateKey: string;
  used: number;
}

const USAGE_KEY = 'grandsoniq-ai-usage-v1';

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadUsage(): AiUsageState {
  const today = todayUtcKey();
  try {
    const raw = localStorage.getItem(USAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AiUsageState;
      if (parsed.dateKey === today && Number.isFinite(parsed.used)) {
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return { dateKey: today, used: 0 };
}

function saveUsage(next: AiUsageState): void {
  try {
    localStorage.setItem(USAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function AiPlaylistPage({ onInspectTrack }: { onInspectTrack: (trackId: string) => void }) {
  const { role, navigate, openAccessModal } = useAuth();
  const { data, firestoreRepo, activeUid, artistName, createUserPlaylist, showToast } = useDemoStore();
  const { playTrack } = useAudio();
  const openDetail = useOptionalOpenDetail();

  const s = accessSummary(role);
  const freePlan = data.plans[1] ?? DEFAULT_PLANS[1];
  const premPlan = data.plans[2] ?? DEFAULT_PLANS[2];
  const dailyLimit = s.roleKey === 'guest' ? 0 : s.effectiveTier === 'premium' ? premPlan.ai : freePlan.ai;

  const [prompt, setPrompt] = useState('');
  const [usage, setUsage] = useState<AiUsageState>(loadUsage);
  const [remoteUsed, setRemoteUsed] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ filter: AiPlaylistFilterSpec; matches: AiMatchedTrack[] } | null>(null);
  const [savedTitle, setSavedTitle] = useState('');

  useEffect(() => {
    if (!firestoreRepo || !activeUid) return;
    return firestoreRepo.subscribeDailyUsage(activeUid, todayUtcKey(), (snap) => {
      setRemoteUsed(snap.aiPlaylistsUsed);
    });
  }, [activeUid, firestoreRepo]);

  const effectiveUsed = firestoreRepo && activeUid && remoteUsed !== null ? remoteUsed : usage.used;
  const remaining = Math.max(dailyLimit - effectiveUsed, 0);
  const approvedCount = useMemo(
    () => data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát').length,
    [data.tracks]
  );

  if (s.roleKey === 'guest') {
    return (
      <>
        <PageHeader title="AI Playlist" sub="Tạo danh sách phát thông minh từ mô tả tự nhiên" />
        <div className="feature-lock-card">
          <div className="feature-lock-icon">
            <Icon name="sparkles" />
          </div>
          <h2>Đăng nhập để dùng AI Playlist</h2>
          <p className="sub">
            AI Playlist phân tích tâm trạng, thể loại và nhịp độ bạn muốn để tuyển chọn bài hát thật từ kho nhạc GrandSoniq.
          </p>
          <div className="tools" style={{ justifyContent: 'center' }}>
            <button type="button" className="btn primary" onClick={() => openAccessModal()}>
              Đăng nhập ngay
            </button>
          </div>
        </div>
      </>
    );
  }

  if (s.isRestrictedDiscoveryLibrary) {
    return (
      <>
        <PageHeader title="AI Playlist" />
        <EmptyState message="Tài khoản phân quyền quản trị/sáng tạo không sử dụng tính năng AI Playlist cá nhân." />
      </>
    );
  }

  const handleGenerate = (customPrompt?: string) => {
    const text = (customPrompt ?? prompt).trim();
    setError('');
    if (!text) {
      setError('Hãy mô tả tâm trạng, thể loại hoặc hoạt động bạn muốn nghe.');
      return;
    }
    if (dailyLimit <= 0) {
      setError('Gói Free hiện không có lượt tạo AI Playlist miễn phí mỗi ngày. Hãy nâng cấp Premium để mở khóa.');
      return;
    }
    if (remaining <= 0) {
      setError(`Bạn đã dùng hết ${dailyLimit} lượt AI Playlist hôm nay. Hãy quay lại vào ngày mai hoặc nâng cấp gói.`);
      return;
    }

    setBusy(true);
    setPrompt(text);
    const dateKey = todayUtcKey();
    window.setTimeout(() => {
      const filter = parseAiPlaylistPrompt(text, data.artists);
      const matches = matchTracksForFilter(filter, data.tracks, artistName);
      setResult({ filter, matches });
      setSavedTitle(filter.suggestedTitle);
      if (firestoreRepo && activeUid) {
        void firestoreRepo
          .incrementAiPlaylistUsage(activeUid, dateKey)
          .then((nextUsed) => setRemoteUsed(nextUsed))
          .catch((err) => {
            showToast(err instanceof Error ? err.message : 'Không thể cập nhật hạn mức AI trên Firestore.');
          });
      } else {
        const nextUsage: AiUsageState = { dateKey, used: usage.used + 1 };
        setUsage(nextUsage);
        saveUsage(nextUsage);
      }
      setBusy(false);
    }, 320);
  };

  const handleSavePlaylist = () => {
    if (!result || !result.matches.length) return;
    const title = savedTitle.trim() || result.filter.suggestedTitle;
    const songIds = result.matches.map((m) => m.track.id);
    createUserPlaylist(title, 'private', role, songIds);
    showToast(`Đã lưu playlist "${title}" (${songIds.length} bài)${firestoreRepo ? ' lên Cloud Firestore' : ' vào Thư viện'}.`);
    navigate('library');
  };

  return (
    <>
      <PageHeader
        title="AI Playlist"
        sub="Mô tả cảm xúc bằng tiếng Việt — tuyển chọn 100% từ kho nhạc thật"
        actions={
          <div className="quota-chip">
            <Icon name="sparkles" />
            <span>
              Còn lại hôm nay: <b>{remaining}/{dailyLimit}</b> lượt
            </span>
          </div>
        }
      />

      <section className="ai-composer-card">
        <label className="field">
          Bạn đang muốn nghe gì?
          <textarea
            value={prompt}
            maxLength={320}
            rows={3}
            placeholder="Ví dụ: Nhạc chill buổi đêm để tập trung học bài, không EDM, khoảng 6 bài..."
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                handleGenerate();
              }
            }}
          />
        </label>

        <div className="ai-chips">
          {AI_PROMPT_SUGGESTIONS.map((sugg) => (
            <button
              key={sugg}
              type="button"
              className="ai-chip"
              onClick={() => {
                setPrompt(sugg);
                setError('');
              }}
            >
              {sugg}
            </button>
          ))}
        </div>

        <div className="ai-composer-foot">
          <small className="sub">
            Kho nhạc khả dụng: <b>{approvedCount}</b> bài đã duyệt · Ctrl+Enter để tạo nhanh
          </small>
          <div className="tools">
            {dailyLimit <= 0 ? (
              <button type="button" className="btn" onClick={() => navigate('premium')}>
                <Icon name="crown" />
                Nâng cấp Premium
              </button>
            ) : null}
            <button
              type="button"
              className="btn primary"
              disabled={busy}
              onClick={() => handleGenerate()}
            >
              <Icon name="sparkles" />
              {busy ? 'Đang phối danh sách...' : 'Tạo playlist bằng AI'}
            </button>
          </div>
        </div>

        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
      </section>

      {result ? (
        <SectionBlock
          title={result.filter.suggestedTitle}
          count={result.matches.length}
          action={
            <button
              type="button"
              className="btn primary small"
              disabled={!result.matches.length}
              onClick={handleSavePlaylist}
            >
              <Icon name="plus" />
              Lưu vào Thư viện
            </button>
          }
        >
          <div className="ai-filter-summary">
            <div className="ai-filter-tags">
              {result.filter.includeGenres.map((g) =>
                openDetail ? (
                  <button
                    key={`ig-${g}`}
                    type="button"
                    className="tier-pill lime tier-pill-link"
                    onClick={() =>
                      openDetail(toGenreDetailTarget(resolveGenreEntry(data.genres, { name: g })))
                    }
                  >
                    + {g}
                  </button>
                ) : (
                  <TierPill key={`ig-${g}`} tone="lime">
                    + {g}
                  </TierPill>
                )
              )}
              {result.filter.includeMoods.map((m) => (
                <TierPill key={`im-${m}`}>{m}</TierPill>
              ))}
              {result.filter.includeArtistNames.map((a) => (
                <TierPill key={`ia-${a}`} tone="info">
                  {a}
                </TierPill>
              ))}
              {result.filter.bpmMin || result.filter.bpmMax ? (
                <TierPill>
                  {result.filter.bpmMin ?? 60}–{result.filter.bpmMax ?? 180} BPM
                </TierPill>
              ) : null}
              {result.filter.excludeGenres.map((g) => (
                <TierPill key={`eg-${g}`} tone="bad">
                  − {g}
                </TierPill>
              ))}
            </div>
            <label className="field" style={{ maxWidth: 420 }}>
              Tên playlist khi lưu
              <input value={savedTitle} maxLength={100} onChange={(e) => setSavedTitle(e.target.value)} />
            </label>
          </div>

          {result.matches.length ? (
            <div className="ai-result-list">
              {result.matches.map((item, idx) => (
                <article key={item.track.id} className="ai-result-row">
                  <span className="ai-result-idx">{idx + 1}</span>
                  <Artwork item={item.track} />
                  <div className="grow">
                    <button type="button" className="title-link cut" onClick={() => onInspectTrack(item.track.id)}>
                      {item.track.name}
                    </button>
                    <small className="sub cut">
                      {artistName(item.track)}
                      {item.track.genre && openDetail ? (
                        <>
                          {' · '}
                          <button
                            type="button"
                            className="sp-genre-link"
                            onClick={() =>
                              openDetail(
                                toGenreDetailTarget({
                                  id: item.track.genreId,
                                  name: item.track.genre,
                                })
                              )
                            }
                          >
                            {item.track.genre}
                          </button>
                        </>
                      ) : item.track.genre ? (
                        ` · ${item.track.genre}`
                      ) : null}
                      {' · '}
                      {item.track.duration ? formatTime(item.track.duration) : '—'}
                    </small>
                    <div className="ai-reason-row">
                      <TierPill tone={item.level === 'EXACT' ? 'lime' : ''}>
                        {item.level === 'EXACT' ? 'Khớp chính xác' : 'Mở rộng gu'}
                      </TierPill>
                      <small className="sub">{item.reasons[0]}</small>
                    </div>
                  </div>
                  <div className="ai-score-col">
                    <span className="ai-score-badge">{Math.min(item.score, 99)}%</span>
                    <button
                      type="button"
                      className="btn small"
                      onClick={() => void playTrack(item.track.id, role)}
                    >
                      <Icon name="play" />
                      Phát
                    </button>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <EmptyState message="Không tìm thấy bài hát phù hợp trong kho nhạc hiện tại. Hãy thử bớt điều kiện loại trừ." />
          )}
        </SectionBlock>
      ) : (
        <section className="ai-guide-grid">
          <article className="ai-guide-card">
            <Icon name="music" />
            <h3>100% kho nhạc thật</h3>
            <p className="sub">AI chỉ trích xuất bộ lọc có cấu trúc (thể loại, mood, BPM, loại trừ); toàn bộ bài hát đều lấy từ danh mục đã duyệt.</p>
          </article>
          <article className="ai-guide-card">
            <Icon name="controls" />
            <h3>Hỗ trợ loại trừ thông minh</h3>
            <p className="sub">Gõ &ldquo;không EDM&rdquo;, &ldquo;trừ Rap&rdquo; hoặc chỉ định số bài mong muốn (VD: &ldquo;10 bài chill&rdquo;) để tinh chỉnh chính xác.</p>
          </article>
          <article className="ai-guide-card">
            <Icon name="clock" />
            <h3>Đồng bộ hạn mức gói</h3>
            <p className="sub">Hạn mức hàng ngày lấy trực tiếp từ bảng chính sách `tier_policies` (Free: {freePlan.ai}/ngày, Premium: {premPlan.ai}/ngày).</p>
          </article>
        </section>
      )}
    </>
  );
}
