import { useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { PAGES } from '@/auth/permissions';
import { PlayArt } from '@/components/Artwork';
import { DataTable, FilterTabs, SearchField } from '@/components/DataTable';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { PageHeader, StatusTag } from '@/components/StatusTag';
import { ShareSongModal } from '@/features/player/ShareSongModal';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { matchText } from '@/lib/format';
import type { Track, TrackKind } from '@/lib/types';

export function TracksPage({
  mode,
  onInspectTrack,
  onEditTrack,
  onCreateRelease,
}: {
  mode: 'releases' | 'review' | 'catalog';
  onInspectTrack: (trackId: string) => void;
  onEditTrack: (trackId: string) => void;
  onCreateRelease: (kind?: TrackKind) => void;
}) {
  const { role, filter, setFilter, query, setQuery, activeArtistId, activePublisherId, activeUserId } = useAuth();
  const { data, artistName, companyName } = useDemoStore();
  const { playTrack } = useAudio();
  const [shareTarget, setShareTarget] = useState<Track | null>(null);

  const isReview = mode === 'review';
  const isOwn = mode === 'releases';

  const myTracks = useMemo(
    () =>
      data.tracks.filter((t) => {
        if (role === 'artist') {
          if (t.artist !== activeArtistId) return false;
          // Studio Nghệ sĩ chỉ hiển thị tác phẩm do chính nghệ sĩ tự đăng;
          // bài do NPH đăng giúp xem tại Profile kèm menu ⋮ báo cáo chỉnh sửa.
          if (isOwn && t.publisher && t.submittedByUid && t.submittedByUid !== activeUserId) {
            return false;
          }
          if (isOwn && t.publisher && !t.submittedByUid) {
            return false;
          }
          return true;
        }
        if (role === 'publisher') return t.publisher === activePublisherId;
        return true;
      }),
    [activeArtistId, activePublisherId, activeUserId, data.tracks, isOwn, role]
  );

  const filterOptions: Array<[string, string]> = isReview
    ? [
        ['all', 'Chờ duyệt'],
        ['approved', 'Đã duyệt'],
        ['rejected', 'Từ chối'],
        ['removed', 'Đã gỡ'],
      ]
    : [
        ['all', 'Tất cả'],
        ['Bài hát', 'Bài hát'],
        ['Album', 'Album'],
        ...(isOwn
          ? ([
              ['draft', 'Bản nháp'],
              ['ready', 'Chờ gửi'],
              ['pending', 'Chờ duyệt'],
              ['rejected', 'Từ chối'],
              ['approved', 'Đã duyệt'],
            ] as Array<[string, string]>)
          : []),
      ];

  const items = useMemo(
    () =>
      myTracks
        .filter((t) => {
          if (!matchText(query, t.name, artistName(t), companyName(t))) return false;
          if (isReview) return t.status === (filter === 'all' ? 'pending' : filter);
          if (!isOwn && t.status !== 'approved') return false;
          return filter === 'all' || t.status === filter || t.kind === filter;
        })
        .sort((a, b) => b.created - a.created),
    [artistName, companyName, filter, isOwn, isReview, myTracks, query]
  );

  return (
    <>
      <PageHeader
        title={PAGES[mode][0]}
        actions={
          isOwn ? (
            <button type="button" className="btn primary" onClick={() => onCreateRelease()}>
              <Icon name="plus" />
              Tạo bản phát hành
            </button>
          ) : undefined
        }
      />
      <div className="toolbar">
        <FilterTabs items={filterOptions} value={filter} onChange={setFilter} />
        <SearchField placeholder="Tìm bản phát hành, nghệ sĩ" value={query} onChange={setQuery} />
      </div>
      <DataTable
        columns={[
          { label: 'Tên bản phát hành', width: 34 },
          { label: 'Loại', width: 13, cls: 'optional' },
          { label: 'Nhà phát hành', width: 20, cls: 'medium' },
          { label: 'Trạng thái', width: 15, cls: 'medium' },
          { label: 'Thao tác', width: 18 },
        ]}
        rows={items.map((t) => [
          <div className="song-info" key={t.id}>
            <PlayArt item={t} role={role} />
            <div className="grow">
              <button type="button" className="cut title-link" onClick={() => onInspectTrack(t.id)}>
                {t.name}
              </button>
              <span className="sub cut">{artistName(t)}</span>
            </div>
          </div>,
          t.kind,
          companyName(t),
          <StatusTag code={t.status} key="st" />,
          <div key="act" className="row-actions-inline">
            <button type="button" className="btn small" onClick={() => onInspectTrack(t.id)}>
              {isReview && t.status === 'pending' ? 'Xét duyệt' : 'Chi tiết'}
            </button>
            <RowMenu
              items={[
                { label: isReview && t.status === 'pending' ? 'Xét duyệt' : 'Xem chi tiết', onClick: () => onInspectTrack(t.id) },
                ...(t.kind === 'Bài hát' && (t.audio || t.id.startsWith('t'))
                  ? [{ label: 'Nghe thử', onClick: () => void playTrack(t.id, role) }]
                  : []),
                { label: 'Chia sẻ', onClick: () => setShareTarget(t) },
                ...((role === 'editor' ||
                  role === 'admin' ||
                  (role === 'publisher' && t.publisher === activePublisherId) ||
                  (role === 'artist' &&
                    t.artist === activeArtistId &&
                    !t.publisher &&
                    (!t.submittedByUid || !activeUserId || t.submittedByUid === activeUserId)))
                  ? [{ label: 'Chỉnh sửa', onClick: () => onEditTrack(t.id) }]
                  : []),
              ]}
            />
          </div>,
        ])}
      />
      <ShareSongModal
        open={Boolean(shareTarget)}
        track={shareTarget}
        onClose={() => setShareTarget(null)}
      />
    </>
  );
}
