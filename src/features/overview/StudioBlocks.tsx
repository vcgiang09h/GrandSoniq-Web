import { Artwork, PlayArt } from '@/components/Artwork';
import { Icon } from '@/components/Icons';
import { computeTrendData } from '@/lib/trend';
import { EmptyState, SectionBlock, StatusTag } from '@/components/StatusTag';
import { useAuth } from '@/auth/useAuth';
import { useDemoStore } from '@/lib/useDemoStore';
import { num, STATE_LABELS } from '@/lib/format';
import type { Artist, EditorialList, PageKey, RoleKey, Track } from '@/lib/types';

export function MediaHero({
  item,
  label,
  title,
  description,
  controls,
}: {
  item: Artist | EditorialList | undefined;
  label: string;
  title: string;
  description: string;
  controls: React.ReactNode;
}) {
  const isArtist = !!item && 'photo' in item && Number.isInteger(item.photo);
  const showPoster =
    !!item && (isArtist || Boolean(item.cover) || item.id !== 'l0' || ('art' in item && item.art !== 4));
  return (
    <section className={`media-hero ${isArtist ? '' : 'promo'}`}>
      {showPoster && item ? (
        <div className="back">
          <Artwork item={item} className="poster" />
        </div>
      ) : null}
      <div className="media-copy">
        <p className="metric-title">
          <Icon name={isArtist ? 'mic' : 'headphones'} />
          {label}
        </p>
        <h2>{title}</h2>
        <p>{description}</p>
        <div className="tools">{controls}</div>
      </div>
    </section>
  );
}

const TILE_COLORS = [
  '#10439c',
  '#c24623',
  '#434269',
  '#a91031',
  '#1d624f',
  '#af4564',
  '#743418',
  '#526127',
  '#22489a',
  '#763666',
];

export function ReleaseStrip({
  title,
  items,
  targetPage,
  onNavigate,
  onInspect,
}: {
  title: string;
  items: Track[];
  targetPage: PageKey;
  onNavigate: (page: PageKey) => void;
  onInspect: (trackId: string) => void;
}) {
  const { artistName } = useDemoStore();
  const isOwn = targetPage === 'releases';
  const tiles = items.slice(0, 5);

  return (
    <SectionBlock
      title={title}
      count={items.length}
      action={
        <button type="button" className="link" onClick={() => onNavigate(targetPage)}>
          Xem tất cả
        </button>
      }
    >
      {tiles.length ? (
        <div className="release-strip">
          {tiles.map((t, i) => (
            <button
              key={t.id}
              type="button"
              className="release-tile"
              style={{ ['--tint' as string]: TILE_COLORS[t.art] || TILE_COLORS[i] }}
              title={`${t.name} · ${artistName(t)} · ${STATE_LABELS[t.status] || t.status}`}
              onClick={() => onInspect(t.id)}
            >
              <Artwork item={t} />
              <span className="tile-label">
                <strong>{t.name}</strong>
                <small className="cut">{artistName(t)}</small>
              </span>
              <span className="tile-note">
                <Icon name={t.kind === 'Album' ? 'disc' : 'music'} />
                {isOwn ? STATE_LABELS[t.status] || t.status : t.kind}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <EmptyState message={isOwn ? 'Chưa có bản phát hành.' : 'Đã xử lý hết hàng đợi.'} />
      )}
    </SectionBlock>
  );
}

export function SpotlightCard({
  role,
  myTracks,
  onNavigate,
}: {
  role: RoleKey;
  myTracks: Track[];
  onNavigate: (page: PageKey) => void;
}) {
  const { activePublisherId } = useAuth();
  const { data } = useDemoStore();
  const isPublisher = role === 'publisher';
  const openReports = data.reports.filter((r) => r.status === 'open');
  const resolvedCount = data.reports.filter((r) => r.status === 'resolved').length;
  const dismissedCount = data.reports.filter((r) => r.status === 'dismissed').length;
  const pendingTracksCount = data.tracks.filter((t) => t.status === 'pending').length;
  const openArtistReports = data.artistReports.filter((r) => r.status === 'open').length;
  const ownCompany = data.companies.find((c) => c.id === activePublisherId) || data.companies[0];

  if (isPublisher) {
    return (
      <section className="studio-scene portrait-scene">
        <p className="metric-title">
          <Icon name="box" />
          Nhà phát hành
        </p>
        <h2>{ownCompany?.name || 'Đơn vị phát hành'}</h2>
        <p>
          {new Set(myTracks.map((t) => t.artist)).size} nghệ sĩ · {myTracks.length} bản phát hành ·{' '}
          {openArtistReports} yêu cầu sửa chờ xử lý
        </p>
        <div className="tools">
          <button type="button" className="btn" onClick={() => onNavigate('company')}>
            Thông tin đơn vị
            <Icon name="arrow" />
          </button>
          {openArtistReports > 0 ? (
            <button type="button" className="btn primary" onClick={() => onNavigate('artist-reports')}>
              Xử lý yêu cầu ({openArtistReports})
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  return (
    <section className={`studio-scene ${role === 'admin' ? 'town-scene' : 'portrait-scene'}`}>
      <p className="metric-title">
        <Icon name="shield" />
        Phản hồi &amp; Kiểm duyệt
      </p>
      <h2>{openReports.length ? `${openReports.length} báo cáo chờ xử lý` : `${data.reports.length} báo cáo đã ghi nhận`}</h2>
      <div className="report-mini-stats">
        <span><b>{openReports.length}</b> chờ xử lý</span>
        <span><b>{resolvedCount}</b> đã xử lý</span>
        <span><b>{dismissedCount}</b> bỏ qua</span>
        <span><b>{pendingTracksCount}</b> bài chờ duyệt</span>
        {openArtistReports > 0 ? <span><b>{openArtistReports}</b> yêu cầu nghệ sĩ</span> : null}
      </div>
      {openReports.length > 0 ? (
        <ul className="report-mini-list">
          {openReports.slice(0, 2).map((r) => (
            <li key={r.id}>
              <strong className="cut">{r.name}</strong>
              <small className="cut">{r.reason || r.kind}</small>
            </li>
          ))}
        </ul>
      ) : (
        <p>
          {pendingTracksCount > 0
            ? `Hiện còn ${pendingTracksCount} bài hát/album đang chờ biên tập kiểm duyệt.`
            : 'Chưa có phản hồi hoặc báo cáo lỗi mới cần xử lý.'}
        </p>
      )}
      <div className="tools">
        <button
          type="button"
          className="btn"
          onClick={() => onNavigate(role === 'admin' ? 'orders' : 'reports')}
        >
          {role === 'admin' ? 'Xem giao dịch & phản hồi' : 'Xử lý báo cáo'}
          <Icon name="arrow" />
        </button>
        {role === 'editor' && pendingTracksCount > 0 ? (
          <button type="button" className="btn primary" onClick={() => onNavigate('review')}>
            Duyệt bài ({pendingTracksCount})
          </button>
        ) : null}
      </div>
    </section>
  );
}

export function TopSongsCard({
  role,
  period,
  myTracks,
  full = false,
  onInspect,
  onNavigateTop,
}: {
  role: RoleKey;
  period: 7 | 28 | 90;
  myTracks: Track[];
  full?: boolean;
  onInspect: (trackId: string) => void;
  onNavigateTop?: () => void;
}) {
  const { artistName } = useDemoStore();
  const songs = myTracks.filter((t) => t.kind === 'Bài hát' && t.status === 'approved').sort((a, b) => b.plays - a.plays);
  const { sum } = computeTrendData(myTracks, period);
  const baseline = myTracks.filter((t) => t.status === 'approved').reduce((total, t) => total + t.plays, 0) || 1;
  const list = full ? songs : songs.slice(0, 3);

  return (
    <section className="rank">
      <div className="line">
        {full ? (
          <h2>Lượt nghe theo bài</h2>
        ) : (
          <>
            <h3>Bài hát</h3>
            {onNavigateTop ? (
              <button type="button" className="icon-btn" title="Tất cả bài hát" aria-label="Tất cả bài hát" onClick={onNavigateTop}>
                <Icon name="chevron" />
              </button>
            ) : null}
          </>
        )}
      </div>
      {list.length ? (
        <ol>
          {list.map((t, i) => (
            <li key={t.id}>
              <div className="song-row">
                <span className="index">{i + 1}</span>
                <PlayArt item={t} role={role} />
                <button type="button" className="grow song-info" onClick={() => onInspect(t.id)}>
                  <span className="grow">
                    <span className="song-title cut">{t.name}</span>
                    <span className="sub cut">{artistName(t)}</span>
                  </span>
                </button>
                <span className="count">{num((t.plays * sum) / baseline)}</span>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState message="Chưa có bài hát." />
      )}
    </section>
  );
}

export function StatusPanel({
  myTracks,
  onFilterRelease,
  onNavigateReleases,
}: {
  myTracks: Track[];
  onFilterRelease: (status: string) => void;
  onNavigateReleases: () => void;
}) {
  return (
    <section className="rank status-rank">
      <div className="line">
        <h3>Trạng thái phát hành</h3>
        <button
          type="button"
          className="icon-btn"
          title="Quản lý bản phát hành"
          aria-label="Quản lý bản phát hành"
          onClick={onNavigateReleases}
        >
          <Icon name="chevron" />
        </button>
      </div>
      <div className="status-rows">
        {(['ready', 'pending', 'rejected', 'approved'] as const).map((key) => (
          <button key={key} type="button" onClick={() => onFilterRelease(key)}>
            <StatusTag code={key} />
            <strong>{myTracks.filter((t) => t.status === key).length}</strong>
          </button>
        ))}
      </div>
    </section>
  );
}

export function PeopleRank({
  role,
  period,
  myTracks,
  companies = false,
  onNavigate,
  onInspectPerson,
  onInspectCompany,
}: {
  role: RoleKey;
  period: 7 | 28 | 90;
  myTracks: Track[];
  companies?: boolean;
  onNavigate: (page: PageKey) => void;
  onInspectPerson?: (id: string) => void;
  onInspectCompany?: (id: string) => void;
}) {
  const { data } = useDemoStore();
  const songs = myTracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát');
  const aggregate = new Map<string, number>();
  for (const t of songs) {
    const key = companies ? t.publisher : t.artist;
    aggregate.set(key, (aggregate.get(key) || 0) + t.plays);
  }
  const scaled = computeTrendData(myTracks, period).sum / (songs.reduce((s, t) => s + t.plays, 0) || 1);
  const results = Array.from(aggregate.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  const targetPage: PageKey = role === 'publisher' ? 'company' : companies ? 'publishers' : 'artists';

  return (
    <section className="rank">
      <div className="line">
        <h3>{companies ? 'Nhà phát hành' : 'Nghệ sĩ'}</h3>
        <button type="button" className="icon-btn" title="Xem tất cả" aria-label="Xem tất cả" onClick={() => onNavigate(targetPage)}>
          <Icon name="chevron" />
        </button>
      </div>
      {results.length ? (
        <ol>
          {results.map(([id, plays], i) => {
            const item = companies ? data.companies.find((c) => c.id === id) : data.artists.find((a) => a.id === id);
            if (!item) return null;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="song-row"
                  onClick={() => {
                    if (companies && onInspectCompany) onInspectCompany(id);
                    else if (role === 'publisher') onNavigate('company');
                    else if (onInspectPerson) onInspectPerson(id);
                    else onNavigate(targetPage);
                  }}
                >
                  <span className="index">{i + 1}</span>
                  {companies ? (
                    <span className="company-letter">{item.name.slice(0, 1)}</span>
                  ) : (
                    <Artwork item={item as Artist} />
                  )}
                  <span className="grow song-title cut">{item.name}</span>
                  <span className="count">{num(plays * scaled)}</span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <EmptyState />
      )}
    </section>
  );
}
