import { useMemo } from 'react';
import { useAuth } from '@/auth/useAuth';
import { Artwork } from '@/components/Artwork';
import { PeriodPicker } from '@/components/DataTable';
import { Icon } from '@/components/Icons';
import { PerformanceChart } from '@/components/PerformanceChart';
import { EmptyState, PageHeader, SectionBlock } from '@/components/StatusTag';
import { exportTrendCsv } from '@/lib/trend';
import { useDemoStore } from '@/lib/useDemoStore';
import { num } from '@/lib/format';
import type { PageKey, TrackKind } from '@/lib/types';
import type { DetailTarget } from '@/features/detail/types';
import { ListenerHomeSection } from '@/features/overview/ListenerHomeSection';
import {
  MediaHero,
  PeopleRank,
  ReleaseStrip,
  SpotlightCard,
  StatusPanel,
  TopSongsCard,
} from '@/features/overview/StudioBlocks';

export function OverviewPage({
  onInspectTrack,
  onOpenDetail,
  onCreateRelease,
  onOpenFeedback,
  onEditArtist,
  onEditPlaylist,
  onOpenSpotlight,
}: {
  onInspectTrack: (trackId: string) => void;
  onOpenDetail?: (target: DetailTarget) => void;
  onCreateRelease: (kind?: TrackKind) => void;
  onOpenFeedback: () => void;
  onEditArtist: (artistId: string) => void;
  onEditPlaylist: (listId: string) => void;
  onOpenSpotlight: () => void;
}) {
  const { role, period, setPeriod, navigate, setFilter, openAccessModal, activeArtistId, activePublisherId } = useAuth();
  const { data, visibleLists, currentProfile } = useDemoStore();

  const myTracks = useMemo(
    () =>
      data.tracks.filter((t) =>
        role === 'artist' ? t.artist === activeArtistId : role === 'publisher' ? t.publisher === activePublisherId : true
      ),
    [activeArtistId, activePublisherId, data.tracks, role]
  );

  const handleFilterRelease = (status: string) => {
    navigate('releases');
    window.setTimeout(() => setFilter(status), 0);
  };

  if (role === 'locked') {
    return (
      <section className="locked-screen">
        <h2>Tài khoản đang bị tạm khóa</h2>
        <p>Tài khoản của bạn hiện không thể thực hiện thao tác phát nhạc hay chỉnh sửa do vi phạm quy định cộng đồng.</p>
        <p>
          <b>Lý do:</b> Vi phạm chính sách phòng nghe chung.
        </p>
        <div className="tools" style={{ justifyContent: 'center' }}>
          <button type="button" className="btn" onClick={onOpenFeedback}>
            Gửi phản hồi hỗ trợ
          </button>
          <button type="button" className="btn primary" onClick={() => openAccessModal()}>
            Đăng nhập tài khoản khác
          </button>
        </div>
      </section>
    );
  }

  if (role === 'admin') {
    const lockedCount = data.users.filter((u) => u.locked).length;
    const activeRooms = data.rooms.filter((r) => r.active).length;
    const revenue = data.orders.filter((o) => o.status === 'Thành công').reduce((s, o) => s + o.amount, 0);
    const quickLinks: Array<[string, PageKey, Parameters<typeof Icon>[0]['name']]> = [
      ['Người dùng', 'users', 'people'],
      ['Nhà phát hành', 'publishers', 'box'],
      ['Thể loại', 'genres', 'queue'],
      ['Gói & hạn mức', 'tiers', 'controls'],
      ['Phòng nghe chung', 'rooms', 'wave'],
      ['Nhật ký dữ liệu', 'exports', 'download'],
      ['Nhật ký hoạt động', 'audit', 'clock'],
    ];

    return (
      <>
        <PageHeader
          title="Tổng quan quản trị"
          actions={
            <button type="button" className="btn primary" onClick={() => exportTrendCsv(myTracks, role, period)}>
              <Icon name="download" />
              Xuất báo cáo
            </button>
          }
        />
        <div className="rbac-summary">
          <div className="rbac-kpi">
            <small>Tổng tài khoản</small>
            <strong>
              {data.users.length} ({lockedCount} tạm khóa)
            </strong>
          </div>
          <div className="rbac-kpi">
            <small>Đơn vị phát hành</small>
            <strong>{data.companies.length} đơn vị</strong>
          </div>
          <div className="rbac-kpi">
            <small>Thể loại nhạc</small>
            <strong>{data.genres.length} thể loại</strong>
          </div>
          <div className="rbac-kpi">
            <small>Phòng nghe đang mở</small>
            <strong>{activeRooms} phòng</strong>
          </div>
          <div className="rbac-kpi">
            <small>Doanh thu thành công</small>
            <strong>{num(revenue)} ₫</strong>
          </div>
        </div>
        <SectionBlock title="Truy cập nhanh">
          <div className="tools">
            {quickLinks.map(([label, target, iconName]) => (
              <button key={target} type="button" className="btn" onClick={() => navigate(target)}>
                <Icon name={iconName} />
                {label}
              </button>
            ))}
          </div>
        </SectionBlock>
        <div className="dashboard" style={{ marginTop: 28 }}>
          <PerformanceChart role={role} period={period} />
          <SpotlightCard role={role} myTracks={myTracks} onNavigate={(p) => navigate(p)} />
        </div>
        <SectionBlock
          title="Lượt nghe nổi bật"
          action={
            <button type="button" className="link" onClick={() => navigate('top')}>
              Xem chi tiết
            </button>
          }
        >
          <div className="studio-ranks">
            <TopSongsCard role={role} period={period} myTracks={myTracks} onInspect={onInspectTrack} onNavigateTop={() => navigate('top')} />
            <PeopleRank
              role={role}
              period={period}
              myTracks={myTracks}
              onNavigate={(p) => navigate(p)}
              onInspectPerson={(id) => onOpenDetail?.({ type: 'artist', id })}
            />
            <PeopleRank
              role={role}
              period={period}
              myTracks={myTracks}
              companies
              onNavigate={(p) => navigate(p)}
              onInspectCompany={(id) => onOpenDetail?.({ type: 'publisher', id })}
            />
          </div>
        </SectionBlock>
      </>
    );
  }

  if (role === 'publisher') {
    const list = [...myTracks].sort((a, b) => b.created - a.created);
    return (
      <>
        <PageHeader
          title="Tổng quan nhà phát hành"
          actions={
            <>
              <PeriodPicker value={period} onChange={setPeriod} />
              <button type="button" className="btn primary" onClick={() => onCreateRelease()}>
                <Icon name="plus" />
                Tạo bản phát hành
              </button>
            </>
          }
        />
        <div className="dashboard">
          <PerformanceChart role={role} period={period} />
          <SpotlightCard role={role} myTracks={myTracks} onNavigate={(p) => navigate(p)} />
        </div>
        <ReleaseStrip title="Phát hành gần đây" items={list} targetPage="releases" onNavigate={(p) => navigate(p)} onInspect={onInspectTrack} />
        <SectionBlock
          title="Lượt nghe nổi bật"
          action={
            <button type="button" className="link" onClick={() => navigate('top')}>
              Xem chi tiết
            </button>
          }
        >
          <div className="studio-ranks">
            <TopSongsCard role={role} period={period} myTracks={myTracks} onInspect={onInspectTrack} onNavigateTop={() => navigate('top')} />
            <PeopleRank
              role={role}
              period={period}
              myTracks={myTracks}
              onNavigate={(p) => navigate(p)}
              onInspectPerson={(id) => onOpenDetail?.({ type: 'artist', id })}
            />
            <StatusPanel myTracks={myTracks} onFilterRelease={handleFilterRelease} onNavigateReleases={() => navigate('releases')} />
          </div>
        </SectionBlock>
      </>
    );
  }

  if (role === 'artist') {
    const person = data.artists.find((a) => a.id === activeArtistId) || data.artists[0] || {
      id: activeArtistId,
      name: currentProfile(role).name,
      photo: 0,
      bio: 'Cập nhật giới thiệu và ảnh đại diện.',
      verified: false,
    };
    const list = [...myTracks].sort((a, b) => b.created - a.created);
    return (
      <>
        <PageHeader
          title="Studio nghệ sĩ"
          actions={
            <>
              <PeriodPicker value={period} onChange={setPeriod} />
              <button type="button" className="btn" onClick={() => onCreateRelease('Album')}>
                Tạo album
              </button>
              <button type="button" className="btn primary" onClick={() => onCreateRelease('Bài hát')}>
                <Icon name="plus" />
                Thêm bài hát
              </button>
            </>
          }
        />
        <div className="dashboard">
          <MediaHero
            item={person}
            label="Hồ sơ nghệ sĩ"
            title={person.name}
            description={person.bio || 'Cập nhật giới thiệu và ảnh đại diện.'}
            controls={
              <button type="button" className="btn" onClick={() => onEditArtist(person.id)}>
                <Icon name="edit" />
                Chỉnh hồ sơ
              </button>
            }
          />
          <PerformanceChart role={role} period={period} />
        </div>
        <ReleaseStrip title="Bản phát hành của tôi" items={list} targetPage="releases" onNavigate={(p) => navigate(p)} onInspect={onInspectTrack} />
        <ReleaseStrip
          title="Khám phá kho nhạc"
          items={data.tracks.filter((t) => t.status === 'approved' && t.kind === 'Bài hát').slice(0, 10)}
          targetPage="top"
          onNavigate={(p) => navigate(p)}
          onInspect={onInspectTrack}
        />
        <SectionBlock
          title="Lượt nghe nổi bật"
          action={
            <button type="button" className="link" onClick={() => navigate('top')}>
              Xem chi tiết
            </button>
          }
        >
          <div className="studio-ranks pair">
            <TopSongsCard role={role} period={period} myTracks={myTracks} onInspect={onInspectTrack} onNavigateTop={() => navigate('top')} />
            <StatusPanel myTracks={myTracks} onFilterRelease={handleFilterRelease} onNavigateReleases={() => navigate('releases')} />
          </div>
        </SectionBlock>
      </>
    );
  }

  if (role === 'editor') {
    const spotlight = data.lists.find((item) => item.id === data.spotlight);
    const lists = visibleLists().filter((item) => item.enabled);
    const pendingItems = myTracks.filter((t) => t.status === 'pending');

    return (
      <>
        <PageHeader
          title="Bàn biên tập"
          actions={
            <button type="button" className="btn primary" onClick={() => navigate('curation')}>
              <Icon name="edit" />
              Chỉnh trang khám phá
            </button>
          }
        />
        <div className="dashboard">
          <MediaHero
            item={spotlight}
            label="Playlist tiêu điểm"
            title={spotlight?.name ?? 'Trang khám phá'}
            description="Nội dung nổi bật trên trang chủ người nghe."
            controls={
              <button type="button" className="btn" onClick={onOpenSpotlight}>
                <Icon name="edit" />
                Chọn playlist
              </button>
            }
          />
          <SpotlightCard role={role} myTracks={myTracks} onNavigate={(p) => navigate(p)} />
        </div>
        <ReleaseStrip title="Bản phát hành chờ duyệt" items={pendingItems} targetPage="review" onNavigate={(p) => navigate(p)} onInspect={onInspectTrack} />
        <SectionBlock
          title="Playlist nổi bật"
          action={
            <button type="button" className="link" onClick={() => navigate('curation')}>
              Chỉnh sửa
            </button>
          }
        >
          {lists.length ? (
            <div className="studio-lists">
              {lists.map((l) => (
                <button key={l.id} type="button" onClick={() => onEditPlaylist(l.id)}>
                  <Artwork item={l} />
                  <span className="cut">{l.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState message="Chưa có playlist." />
          )}
        </SectionBlock>
      </>
    );
  }

  // Listener Home (guest, free, premium, expired) — NhacCuaTui-inspired layout
  return (
    <ListenerHomeSection
      onInspectTrack={onInspectTrack}
      onOpenDetail={onOpenDetail}
      onOpenFeedback={onOpenFeedback}
    />
  );
}
