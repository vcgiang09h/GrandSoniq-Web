import { useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { isListenerRole } from '@/auth/permissions';
import { Artwork, PlayArt } from '@/components/Artwork';
import { PeriodPicker, SearchField } from '@/components/DataTable';
import { Icon } from '@/components/Icons';
import { EmptyState, PageHeader, SectionBlock, TierPill } from '@/components/StatusTag';
import { formatDate, formatTime, matchText, num } from '@/lib/format';
import { resolveGenreEntry, toGenreDetailTarget } from '@/lib/genres';
import { computeTrendData, exportOverviewReportCsv } from '@/lib/trend';
import { useDemoStore } from '@/lib/useDemoStore';
import type { DetailTarget } from '@/features/detail/types';

type SortKey = 'plays' | 'newest' | 'title';

export function TopChartsPage({
  onInspectTrack,
  onOpenDetail,
}: {
  onInspectTrack: (trackId: string) => void;
  onOpenDetail?: (target: DetailTarget) => void;
}) {
  const { role, period, setPeriod, navigate, activeArtistId, activePublisherId } = useAuth();
  const { data, artistName, companyName } = useDemoStore();
  const isListener = isListenerRole(role);
  const isAdmin = role === 'admin';
  const isStudioSummary = role === 'admin' || role === 'publisher' || role === 'editor';

  const [query, setQuery] = useState('');
  const [genreFilter, setGenreFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortKey>('plays');

  const chartTracks = useMemo(
    () =>
      role === 'publisher'
        ? data.tracks.filter((t) => t.publisher === activePublisherId && t.status === 'approved' && t.kind === 'Bài hát')
        : data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát'),
    [activePublisherId, data.tracks, role]
  );

  const myTracks = useMemo(
    () =>
      data.tracks.filter((t) =>
        role === 'artist' ? t.artist === activeArtistId : role === 'publisher' ? t.publisher === activePublisherId : true
      ),
    [activeArtistId, activePublisherId, data.tracks, role]
  );

  const totalPlaysAll = useMemo(
    () => chartTracks.reduce((sum, t) => sum + t.plays, 0),
    [chartTracks]
  );
  const trend = useMemo(() => computeTrendData(chartTracks, period), [chartTracks, period]);
  const scaleFactor = totalPlaysAll > 0 ? trend.sum / totalPlaysAll : 0;

  const genres = useMemo(
    () =>
      Array.from(new Set(chartTracks.map((t) => t.genre).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b, 'vi')
      ),
    [chartTracks]
  );

  const filteredSongs = useMemo(() => {
    const base = chartTracks.filter((t) => {
      if (genreFilter !== 'all' && t.genre !== genreFilter) return false;
      return matchText(query, t.name, artistName(t), companyName(t), t.genre);
    });
    if (sortBy === 'newest') return [...base].sort((a, b) => b.created - a.created);
    if (sortBy === 'title') return [...base].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    return [...base].sort((a, b) => b.plays - a.plays);
  }, [artistName, chartTracks, companyName, genreFilter, query, sortBy]);

  const maxSongPlays = useMemo(
    () => Math.max(1, ...chartTracks.map((t) => t.plays)),
    [chartTracks]
  );

  const topArtists = useMemo(() => {
    const map = new Map<string, { plays: number; songs: number }>();
    for (const t of chartTracks) {
      if (!t.artist) continue;
      const cur = map.get(t.artist) ?? { plays: 0, songs: 0 };
      map.set(t.artist, { plays: cur.plays + t.plays, songs: cur.songs + 1 });
    }
    return Array.from(map.entries())
      .map(([id, stat]) => ({ id, ...stat, item: data.artists.find((a) => a.id === id) }))
      .filter((x) => Boolean(x.item))
      .sort((a, b) => b.plays - a.plays);
  }, [chartTracks, data.artists]);

  const topPublishers = useMemo(() => {
    const map = new Map<string, { plays: number; songs: number }>();
    for (const t of chartTracks) {
      if (!t.publisher) continue;
      const cur = map.get(t.publisher) ?? { plays: 0, songs: 0 };
      map.set(t.publisher, { plays: cur.plays + t.plays, songs: cur.songs + 1 });
    }
    return Array.from(map.entries())
      .map(([id, stat]) => ({ id, ...stat, item: data.companies.find((c) => c.id === id) }))
      .filter((x) => Boolean(x.item))
      .sort((a, b) => b.plays - a.plays);
  }, [chartTracks, data.companies]);

  const genreStats = useMemo(() => {
    const map = new Map<string, { plays: number; songs: number }>();
    for (const t of chartTracks) {
      const g = t.genre || 'Khác';
      const cur = map.get(g) ?? { plays: 0, songs: 0 };
      map.set(g, { plays: cur.plays + t.plays, songs: cur.songs + 1 });
    }
    return Array.from(map.entries())
      .map(([genre, stat]) => ({ genre, ...stat }))
      .sort((a, b) => b.plays - a.plays)
      .slice(0, 6);
  }, [chartTracks]);

  const topSong = [...chartTracks].sort((a, b) => b.plays - a.plays)[0];
  const topArtist = topArtists[0];
  const topPublisher = topPublishers[0];
  const maxArtistPlays = Math.max(1, topArtist?.plays ?? 0);
  const maxPubPlays = Math.max(1, topPublisher?.plays ?? 0);
  const maxGenrePlays = Math.max(1, genreStats[0]?.plays ?? 0);

  return (
    <>
      <PageHeader
        title={isStudioSummary ? 'Lượt nghe nổi bật' : 'Bảng xếp hạng'}
        actions={
          <>
            {isStudioSummary ? (
              <button type="button" className="btn" onClick={() => navigate('home')}>
                <Icon name="arrow" />
                Về tổng quan
              </button>
            ) : null}
            <PeriodPicker value={period} onChange={setPeriod} />
            {!isListener ? (
              <button
                type="button"
                className="btn primary"
                onClick={() =>
                  exportOverviewReportCsv({
                    tracks: myTracks,
                    reports: data.reports,
                    artistReports: data.artistReports,
                    orders: data.orders,
                    users: data.users,
                    role,
                    days: period,
                  })
                }
              >
                <Icon name="download" />
                Xuất báo cáo
              </button>
            ) : null}
          </>
        }
      />

      {isStudioSummary ? (
        <>
          <div className="rbac-summary top-kpis">
            <div className="rbac-kpi">
              <small>Tổng lượt nghe tích lũy</small>
              <strong>{num(totalPlaysAll)}</strong>
            </div>
            <div className="rbac-kpi">
              <small>Ước tính {period} ngày qua</small>
              <strong>{num(trend.sum)}</strong>
            </div>
            <div className="rbac-kpi">
              <small>Bài hát đang thống kê</small>
              <strong>{chartTracks.length} bài</strong>
            </div>
            <div className="rbac-kpi">
              <small>Nghệ sĩ dẫn đầu</small>
              <strong className="cut">{topArtist?.item?.name || '—'}</strong>
            </div>
            <div className="rbac-kpi">
              <small>{role === 'publisher' ? 'Bài hát dẫn đầu' : 'Nhà phát hành dẫn đầu'}</small>
              <strong className="cut">
                {role === 'publisher' ? topSong?.name || '—' : topPublisher?.item?.name || '—'}
              </strong>
            </div>
          </div>
        </>
      ) : null}

      <SectionBlock title={`Bảng xếp hạng bài hát (${filteredSongs.length})`}>
        <div className="toolbar top-toolbar">
          <SearchField placeholder="Tìm bài hát, nghệ sĩ, nhà phát hành..." value={query} onChange={setQuery} />
          <div className="top-filter-controls">
            <label className="select">
              <select
                aria-label="Lọc theo thể loại"
                value={genreFilter}
                onChange={(e) => setGenreFilter(e.target.value)}
              >
                <option value="all">Tất cả thể loại</option>
                {genres.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <Icon name="down" />
            </label>
            <label className="select">
              <select
                aria-label="Sắp xếp bài hát"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
              >
                <option value="plays">Lượt nghe cao nhất</option>
                <option value="newest">Mới phát hành</option>
                <option value="title">Tên A → Z</option>
              </select>
              <Icon name="down" />
            </label>
          </div>
        </div>

        {filteredSongs.length ? (
          <div className="top-table-wrap">
            <table className="top-table">
              <thead>
                <tr>
                  <th className="col-rank">#</th>
                  <th>Bài hát</th>
                  <th className="col-hide-sm">Thể loại</th>
                  <th className="col-hide-md">Đơn vị phát hành</th>
                  <th className="col-hide-sm">Thời lượng</th>
                  <th className="col-plays">Lượt nghe &amp; tỷ trọng</th>
                  <th className="col-hide-md col-num">{period} ngày</th>
                  <th className="col-action">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredSongs.map((t, i) => {
                  const pct = Math.max(4, Math.round((t.plays / maxSongPlays) * 100));
                  const periodPlays = Math.round(t.plays * scaleFactor);
                  const pubText = t.publisher ? companyName(t) || '—' : 'Tự phát hành';
                  return (
                    <tr key={t.id}>
                      <td className="col-rank">
                        <span className={`top-rank-num ${i < 3 ? `rank-${i + 1}` : ''}`.trim()}>
                          {i + 1}
                        </span>
                      </td>
                      <td>
                        <div className="song-info">
                          <PlayArt item={t} role={role} />
                          <div className="grow">
                            <button
                              type="button"
                              className="title-link cut top-song-title"
                              onClick={() => onInspectTrack(t.id)}
                            >
                              {t.name}
                            </button>
                            <span className="sub cut">
                              {artistName(t)}
                              {t.created ? ` · ${formatDate(t.created)}` : ''}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="col-hide-sm">
                        {t.genre && onOpenDetail ? (
                          <button
                            type="button"
                            className="tier-pill tier-pill-link"
                            onClick={() =>
                              onOpenDetail(toGenreDetailTarget({ id: t.genreId, name: t.genre }))
                            }
                          >
                            {t.genre}
                          </button>
                        ) : (
                          <TierPill>{t.genre || 'Khác'}</TierPill>
                        )}
                      </td>
                      <td className="col-hide-md">
                        <span className="sub cut">{pubText}</span>
                      </td>
                      <td className="col-hide-sm">
                        <span className="sub">{t.duration && t.duration > 0 ? formatTime(t.duration) : '—'}</span>
                      </td>
                      <td className="col-plays">
                        <div className="top-bar-cell">
                          <div className="top-bar-meta">
                            <b>{num(t.plays)}</b>
                            <small>{Math.round((t.plays / (totalPlaysAll || 1)) * 100)}%</small>
                          </div>
                          <div className="top-bar-track" aria-hidden="true">
                            <span style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className="col-hide-md col-num">
                        <span className="top-period-val">{num(periodPlays)}</span>
                      </td>
                      <td className="col-action">
                        <button type="button" className="btn small" onClick={() => onInspectTrack(t.id)}>
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState message="Không tìm thấy bài hát phù hợp với bộ lọc." />
        )}
      </SectionBlock>

      {isStudioSummary ? (
        <SectionBlock title="Phân tích theo Nghệ sĩ, Nhà phát hành & Thể loại">
          <div className={`top-insights-grid ${role === 'publisher' ? 'two' : ''}`.trim()}>
            <section className="top-insight-card">
              <div className="line">
                <h3>Top Nghệ sĩ</h3>
                <button
                  type="button"
                  className="link"
                  onClick={() => navigate(role === 'publisher' ? 'company' : 'artists')}
                >
                  Xem tất cả
                </button>
              </div>
              {topArtists.length ? (
                <div className="top-insight-list">
                  {topArtists.slice(0, 5).map(({ id, item, plays, songs }, i) => (
                    <button
                      key={id}
                      type="button"
                      className="top-insight-row"
                      onClick={() =>
                        onOpenDetail ? onOpenDetail({ type: 'artist', id }) : navigate('artists')
                      }
                    >
                      <span className={`top-rank-num ${i < 3 ? `rank-${i + 1}` : ''}`.trim()}>
                        {i + 1}
                      </span>
                      {item ? <Artwork item={item} /> : null}
                      <div className="grow">
                        <div className="top-bar-meta">
                          <strong className="cut">{item?.name}</strong>
                          <small>{num(plays)}</small>
                        </div>
                        <div className="top-bar-track">
                          <span style={{ width: `${Math.max(5, Math.round((plays / maxArtistPlays) * 100))}%` }} />
                        </div>
                        <small className="sub">{songs} bài hát</small>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState message="Chưa có dữ liệu nghệ sĩ." />
              )}
            </section>

            {role !== 'publisher' ? (
              <section className="top-insight-card">
                <div className="line">
                  <h3>Top Nhà phát hành</h3>
                  <button type="button" className="link" onClick={() => navigate('publishers')}>
                    Xem tất cả
                  </button>
                </div>
                {topPublishers.length ? (
                  <div className="top-insight-list">
                    {topPublishers.slice(0, 5).map(({ id, item, plays, songs }, i) => (
                      <button
                        key={id}
                        type="button"
                        className="top-insight-row"
                        onClick={() =>
                          onOpenDetail ? onOpenDetail({ type: 'publisher', id }) : navigate('publishers')
                        }
                      >
                        <span className={`top-rank-num ${i < 3 ? `rank-${i + 1}` : ''}`.trim()}>
                          {i + 1}
                        </span>
                        <span className="company-letter">{item?.name?.slice(0, 1) || 'P'}</span>
                        <div className="grow">
                          <div className="top-bar-meta">
                            <strong className="cut">{item?.name}</strong>
                            <small>{num(plays)}</small>
                          </div>
                          <div className="top-bar-track purple">
                            <span style={{ width: `${Math.max(5, Math.round((plays / maxPubPlays) * 100))}%` }} />
                          </div>
                          <small className="sub">{songs} bài hát</small>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : (
                  <EmptyState message="Chưa có dữ liệu nhà phát hành." />
                )}
              </section>
            ) : null}

            <section className="top-insight-card">
              <div className="line">
                <h3>Theo Thể loại</h3>
                {isAdmin ? (
                  <button type="button" className="link" onClick={() => navigate('genres')}>
                    Quản lý
                  </button>
                ) : null}
              </div>
              {genreStats.length ? (
                <div className="top-insight-list">
                  {genreStats.map(({ genre, plays, songs }) => (
                    <button
                      key={genre}
                      type="button"
                      className="top-insight-row no-avatar"
                      onClick={() => {
                        if (onOpenDetail) {
                          onOpenDetail(toGenreDetailTarget(resolveGenreEntry(data.genres, { name: genre })));
                        } else {
                          setGenreFilter(genreFilter === genre ? 'all' : genre);
                        }
                      }}
                    >
                      <div className="grow">
                        <div className="top-bar-meta">
                          <strong className="cut">{genre}</strong>
                          <small>
                            {num(plays)} lượt · {songs} bài
                          </small>
                        </div>
                        <div className="top-bar-track teal">
                          <span style={{ width: `${Math.max(5, Math.round((plays / maxGenrePlays) * 100))}%` }} />
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState message="Chưa có dữ liệu thể loại." />
              )}
            </section>
          </div>
        </SectionBlock>
      ) : null}
    </>
  );
}
