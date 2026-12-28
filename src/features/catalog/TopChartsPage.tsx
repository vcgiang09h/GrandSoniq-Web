import { useMemo } from 'react';
import { useAuth } from '@/auth/useAuth';
import { isListenerRole } from '@/auth/permissions';
import { PeriodPicker } from '@/components/DataTable';
import { Icon } from '@/components/Icons';
import { exportTrendCsv } from '@/lib/trend';
import { PageHeader } from '@/components/StatusTag';
import { useDemoStore } from '@/lib/useDemoStore';
import { TopSongsCard } from '@/features/overview/StudioBlocks';

export function TopChartsPage({ onInspectTrack }: { onInspectTrack: (trackId: string) => void }) {
  const { role, period, setPeriod, activeArtistId, activePublisherId } = useAuth();
  const { data } = useDemoStore();
  const isListener = isListenerRole(role);

  const chartTracks = useMemo(
    () =>
      role === 'publisher'
        ? data.tracks.filter((t) => t.publisher === activePublisherId)
        : data.tracks.filter((t) => t.status === 'approved'),
    [activePublisherId, data.tracks, role]
  );

  const myTracks = useMemo(
    () =>
      data.tracks.filter((t) =>
        role === 'artist' ? t.artist === activeArtistId : role === 'publisher' ? t.publisher === activePublisherId : true
      ),
    [activeArtistId, activePublisherId, data.tracks, role]
  );

  return (
    <>
      <PageHeader
        title="Bảng xếp hạng"
        actions={
          <>
            <PeriodPicker value={period} onChange={setPeriod} />
            {!isListener ? (
              <button type="button" className="btn primary" onClick={() => exportTrendCsv(myTracks, role, period)}>
                <Icon name="download" />
                Xuất báo cáo
              </button>
            ) : null}
          </>
        }
      />
      <TopSongsCard role={role} period={period} myTracks={chartTracks} full onInspect={onInspectTrack} />
    </>
  );
}
