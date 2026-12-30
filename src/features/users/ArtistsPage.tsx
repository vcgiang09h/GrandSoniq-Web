import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { canModerateRole } from '@/auth/permissions';
import { Artwork, InitialAvatar, PlayArt } from '@/components/Artwork';
import { DataTable, FilterTabs, SearchField } from '@/components/DataTable';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { EmptyState, PageHeader, SectionBlock, StatusTag, TierPill } from '@/components/StatusTag';
import { ShareSongModal } from '@/features/player/ShareSongModal';
import { CreateAccountModal } from '@/features/users/CreateAccountModal';
import type { DetailTarget } from '@/features/detail/types';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { CLOUDINARY_FOLDERS } from '@/lib/cloudinary';
import { matchText, num, uid } from '@/lib/format';
import type { Artist, Track } from '@/lib/types';

export function ArtistModal({ artist, onClose }: { artist: Artist | null; onClose: () => void }) {
  const { role } = useAuth();
  const { saveArtistProfile, saveFiles } = useDemoStore();
  const [name, setName] = useState(artist?.name || '');
  const [bio, setBio] = useState(artist?.bio || '');
  const [verified, setVerified] = useState(artist?.verified ?? false);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  if (!artist) return <DialogModal open={false} title="" onClose={onClose} children={null} />;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const tn = name.trim();
      if (!tn) throw new Error('Hãy nhập đầy đủ nội dung bắt buộc.');
      let nextCover = artist.cover ?? null;
      if (coverFile) {
        if (!['image/png', 'image/jpeg', 'image/webp'].includes(coverFile.type) || coverFile.size > 12 * 1024 * 1024) {
          throw new Error('Chọn ảnh JPG, PNG hoặc WebP dưới 12 MB.');
        }
        const bitmap = await createImageBitmap(coverFile);
        bitmap.close();
        nextCover = uid();
        const remoteUrls = await saveFiles([[nextCover, coverFile]], CLOUDINARY_FOLDERS.avatarsArtists);
        nextCover = remoteUrls.get(nextCover) ?? nextCover;
      }
      saveArtistProfile(
        artist.id,
        { name: tn, bio: bio.trim(), verified: canModerateRole(role) ? verified : undefined, cover: nextCover },
        role
      );
      setBusy(false);
      onClose();
    } catch (err) {
      setBusy(false);
      setError(err instanceof Error ? err.message : 'Không thể lưu thay đổi.');
    }
  };

  return (
    <DialogModal open={!!artist} title="Hồ sơ nghệ sĩ" onClose={onClose} busy={busy}>
      <form onSubmit={handleSave}>
        <div className="form-grid">
          <div className="song-info">
            <Artwork item={artist} />
            <span>{artist.name}</span>
          </div>
          <label className="field">
            Nghệ danh
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} />
          </label>
          <label className="field">
            Giới thiệu
            <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={400} />
          </label>
          <label className="field">
            Tải ảnh lên
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                setCoverFile(f);
                if (preview) URL.revokeObjectURL(preview);
                setPreview(f ? URL.createObjectURL(f) : '');
              }}
            />
            {preview ? <img className="form-preview" alt="Ảnh xem trước" src={preview} /> : null}
          </label>
          {canModerateRole(role) ? (
            <label className="check-row">
              <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
              Đã xác minh nghệ sĩ
            </label>
          ) : null}
        </div>
        {error ? <p className="error" role="alert">{error}</p> : null}
        <div className="modal-actions">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            Lưu hồ sơ
          </button>
        </div>
      </form>
    </DialogModal>
  );
}

export function ArtistsPage({ onOpenDetail }: { onOpenDetail?: (target: DetailTarget) => void }) {
  const { role, query, setQuery } = useAuth();
  const { data } = useDemoStore();
  const [editing, setEditing] = useState<Artist | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [verifiedFilter, setVerifiedFilter] = useState<'all' | 'verified' | 'unverified'>('all');
  const [sortBy, setSortBy] = useState<'plays' | 'tracks' | 'name'>('plays');

  const artistStats = useMemo(() => {
    const map = new Map<string, { plays: number; songs: number; albums: number }>();
    for (const t of data.tracks) {
      if (!t.artist) continue;
      const cur = map.get(t.artist) ?? { plays: 0, songs: 0, albums: 0 };
      if (t.kind === 'Album') {
        cur.albums += 1;
      } else if (t.status === 'approved') {
        cur.songs += 1;
        cur.plays += t.plays;
      }
      map.set(t.artist, cur);
    }
    return map;
  }, [data.tracks]);

  const enriched = useMemo(() => {
    return data.artists.map((a) => {
      const stat = artistStats.get(a.id) ?? { plays: 0, songs: 0, albums: 0 };
      return { artist: a, ...stat };
    });
  }, [artistStats, data.artists]);

  const maxPlays = useMemo(() => Math.max(1, ...enriched.map((x) => x.plays)), [enriched]);
  const totalPlays = useMemo(() => enriched.reduce((s, x) => s + x.plays, 0), [enriched]);
  const verifiedCount = useMemo(() => data.artists.filter((a) => a.verified).length, [data.artists]);
  const topArtist = useMemo(() => [...enriched].sort((a, b) => b.plays - a.plays)[0], [enriched]);

  const filtered = useMemo(() => {
    const base = enriched.filter((x) => {
      if (verifiedFilter === 'verified' && !x.artist.verified) return false;
      if (verifiedFilter === 'unverified' && x.artist.verified) return false;
      return matchText(query, x.artist.name, x.artist.bio);
    });
    if (sortBy === 'tracks') return [...base].sort((a, b) => b.songs + b.albums - (a.songs + a.albums));
    if (sortBy === 'name') return [...base].sort((a, b) => a.artist.name.localeCompare(b.artist.name, 'vi'));
    return [...base].sort((a, b) => b.plays - a.plays || b.songs - a.songs);
  }, [enriched, query, sortBy, verifiedFilter]);

  return (
    <>
      <PageHeader
        title="Nghệ sĩ"
        actions={
          <>
            {role === 'admin' ? (
              <>
                <button type="button" className="btn primary" onClick={() => setCreateOpen(true)}>
                  <Icon name="plus" />
                  Tạo tài khoản
                </button>
              </>
            ) : null}
          </>
        }
      />

      <div className="rbac-summary top-kpis">
        <div className="rbac-kpi">
          <small>Tổng nghệ sĩ</small>
          <strong>{data.artists.length}</strong>
        </div>
        <div className="rbac-kpi">
          <small>Đã xác minh</small>
          <strong>{verifiedCount}</strong>
        </div>
        <div className="rbac-kpi">
          <small>Tổng lượt nghe</small>
          <strong>{num(totalPlays)}</strong>
        </div>
        <div className="rbac-kpi">
          <small>Dẫn đầu lượt nghe</small>
          <strong className="cut">{topArtist?.artist.name || '—'}</strong>
        </div>
      </div>

      <div className="toolbar top-toolbar">
        <FilterTabs
          items={[
            ['all', 'Tất cả'],
            ['verified', 'Đã xác minh'],
            ['unverified', 'Chưa xác minh'],
          ]}
          value={verifiedFilter}
          onChange={(v) => setVerifiedFilter(v as 'all' | 'verified' | 'unverified')}
        />
        <div className="top-filter-controls">
          <SearchField placeholder="Tìm nghệ sĩ..." value={query} onChange={setQuery} />
          <label className="select">
            <select
              aria-label="Sắp xếp nghệ sĩ"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'plays' | 'tracks' | 'name')}
            >
              <option value="plays">Lượt nghe cao nhất</option>
              <option value="tracks">Nhiều tác phẩm nhất</option>
              <option value="name">Tên A → Z</option>
            </select>
            <Icon name="down" />
          </label>
        </div>
      </div>

      {filtered.length ? (
        <div className="top-table-wrap">
          <table className="top-table">
            <thead>
              <tr>
                <th className="col-rank">#</th>
                <th>Nghệ sĩ</th>
                <th className="col-hide-sm">Trạng thái</th>
                <th className="col-hide-sm col-num">Bài hát</th>
                <th className="col-hide-md col-num">Album</th>
                <th className="col-plays">Lượt nghe &amp; tỷ trọng</th>
                <th className="col-action" style={{ width: 185 }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ artist: a, plays, songs, albums }, idx) => {
                const pct = plays > 0 ? Math.max(4, Math.round((plays / maxPlays) * 100)) : 0;
                const share = totalPlays > 0 ? Math.round((plays / totalPlays) * 100) : 0;
                return (
                  <tr key={a.id}>
                    <td className="col-rank">
                      <span className={`top-rank-num ${idx < 3 ? `rank-${idx + 1}` : ''}`.trim()}>
                        {idx + 1}
                      </span>
                    </td>
                    <td>
                      <div className="song-info">
                        <button
                          type="button"
                          className="play-art"
                          aria-label={`Xem hồ sơ ${a.name}`}
                          onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
                        >
                          <InitialAvatar name={a.name} src={a.cover} size={44} />
                        </button>
                        <div className="grow">
                          <div className="pub-artist-name-row" style={{ justifyContent: 'flex-start' }}>
                            <button
                              type="button"
                              className="title-link cut top-song-title"
                              onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
                            >
                              {a.name}
                            </button>
                            {a.verified ? (
                              <span className="pub-verified-dot" title="Nghệ sĩ đã xác minh">
                                <Icon name="check" />
                              </span>
                            ) : null}
                          </div>
                          {role === 'admin' || role === 'editor' ? (
                            <span className="sub cut">{a.id}</span>
                          ) : (
                            <span className="sub cut">{songs + albums} tác phẩm</span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="col-hide-sm">
                      <TierPill tone={a.verified ? 'lime' : ''}>
                        {a.verified ? 'Đã xác minh' : 'Chưa xác minh'}
                      </TierPill>
                    </td>
                    <td className="col-hide-sm col-num">{songs}</td>
                    <td className="col-hide-md col-num">{albums}</td>
                    <td className="col-plays">
                      <div className="top-bar-cell">
                        <div className="top-bar-meta">
                          <b>{num(plays)}</b>
                          <small>{share}%</small>
                        </div>
                        <div className="top-bar-track">
                          <span style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    </td>
                    <td className="col-action">
                      <div className="row-actions-inline" style={{ justifyContent: 'flex-end' }}>
                        <button
                          type="button"
                          className="btn small"
                          onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
                        >
                          Chi tiết
                        </button>
                        <RowMenu
                          items={[
                            { label: 'Xem trang nghệ sĩ', onClick: () => onOpenDetail?.({ type: 'artist', id: a.id }) },
                            { label: 'Sửa hồ sơ', onClick: () => setEditing(a) },
                          ]}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <EmptyState message="Không tìm thấy nghệ sĩ phù hợp." />
      )}
      <ArtistModal key={editing?.id || 'none'} artist={editing} onClose={() => setEditing(null)} />
      <CreateAccountModal open={createOpen} defaultRole="artist" onClose={() => setCreateOpen(false)} />
    </>
  );
}

export function ProfilePage({
  onInspectTrack,
  onOpenDetail,
}: {
  onInspectTrack: (trackId: string) => void;
  onOpenDetail?: (target: DetailTarget) => void;
}) {
  const { role, activeArtistId, firebaseUser } = useAuth();
  const { data, artistName, companyName, currentProfile } = useDemoStore();
  const { playTrack } = useAudio();
  const [editing, setEditing] = useState<Artist | null>(null);
  const [shareTarget, setShareTarget] = useState<Track | null>(null);

  const profile = currentProfile(role);
  const person = data.artists.find((a) => a.id === activeArtistId) || data.artists[0];
  const allOwn = data.tracks.filter((t) => t.artist === activeArtistId);
  const published = allOwn
    .filter((t) => t.status === 'approved' && t.kind === 'Bài hát')
    .sort((a, b) => b.created - a.created);
  const pending = allOwn.filter((t) => t.status === 'pending' || t.status === 'ready');
  const removed = allOwn.filter((t) => t.status === 'removed' || t.status === 'rejected');
  const totalPlays = allOwn.reduce((sum, t) => sum + (Number(t.plays) || 0), 0);

  if (!person) {
    return (
      <>
        <PageHeader title="Hồ sơ nghệ sĩ" />
        <EmptyState />
      </>
    );
  }

  const avatarSrc = person.cover || firebaseUser?.photoURL || profile.avatarUrl;
  const contactEmail = profile.email || firebaseUser?.email || '';

  return (
    <>
      <PageHeader
        title="Hồ sơ nghệ sĩ"
        actions={
          <button type="button" className="btn primary" onClick={() => setEditing(person)}>
            <Icon name="edit" />
            Chỉnh hồ sơ
          </button>
        }
      />

      {/* Unified Profile Hero Card */}
      <section className="pub-hero-card">
        <div className="pub-hero-main">
          <div className="pub-hero-avatar">
            <InitialAvatar name={person.name} src={avatarSrc} size={96} />
          </div>
          <div className="pub-hero-copy">
            <div className="pub-hero-badges">
              <TierPill tone="lime">Nghệ sĩ</TierPill>
              {person.verified ? (
                <TierPill tone="lime">
                  <Icon name="check" /> Đã xác minh
                </TierPill>
              ) : (
                <TierPill>Chưa xác minh</TierPill>
              )}
            </div>
            <h2>{person.name}</h2>
            {person.bio ? <p className="sub">{person.bio}</p> : null}
            {contactEmail ? (
              <div className="pub-rep-row">
                <InitialAvatar name={profile.name || person.name} src={avatarSrc} size={28} />
                <div className="pub-rep-meta">
                  <small className="sub">{contactEmail}</small>
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="pub-hero-kpis">
          <div className="pub-kpi-box">
            <small>Tổng tác phẩm</small>
            <strong>{num(allOwn.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Đã phát hành</small>
            <strong>{num(published.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Chờ duyệt</small>
            <strong>{num(pending.length)}</strong>
          </div>
          <div className="pub-kpi-box">
            <small>Tổng lượt nghe</small>
            <strong>{num(totalPlays)}</strong>
          </div>
        </div>
      </section>

      <SectionBlock title="Bài hát đã phát hành" count={published.length}>
        <DataTable
          columns={[
            { label: '#', width: 7 },
            { label: 'Tên bài hát', width: 38 },
            { label: 'Nhà phát hành', width: 24, cls: 'medium' },
            { label: 'Trạng thái', width: 15, cls: 'medium' },
            { label: 'Thao tác', width: 16 },
          ]}
          rows={published.map((t, idx) => [
            <span key="idx" className="sub">{idx + 1}</span>,
            <div className="song-info" key={t.id}>
              <PlayArt item={t} role={role} />
              <div className="grow">
                <button type="button" className="cut title-link" onClick={() => onInspectTrack(t.id)}>
                  {t.name}
                </button>
                <span className="sub cut">{artistName(t)}</span>
              </div>
            </div>,
            t.publisher && onOpenDetail ? (
              <button
                key="pub"
                type="button"
                className="cut title-link"
                onClick={() => onOpenDetail({ type: 'publisher', id: t.publisher })}
              >
                {companyName(t)}
              </button>
            ) : (
              companyName(t)
            ),
            <StatusTag key="st" code={t.status} />,
            <div key="act" className="row-actions-inline">
              <button type="button" className="btn small" onClick={() => onInspectTrack(t.id)}>
                Chi tiết
              </button>
              <RowMenu
                items={[
                  { label: 'Xem chi tiết / Credits', onClick: () => onInspectTrack(t.id) },
                  ...(t.audio || t.id.startsWith('t')
                    ? [{ label: 'Nghe thử', onClick: () => void playTrack(t.id, role) }]
                    : []),
                  { label: 'Chia sẻ', onClick: () => setShareTarget(t) },
                  ...(role === 'artist' && t.publisher
                    ? [{ label: 'Báo cáo NPH chỉnh sửa', onClick: () => onInspectTrack(t.id) }]
                    : []),
                ]}
              />
            </div>,
          ])}
        />
      </SectionBlock>
      {pending.length ? (
        <SectionBlock title="Tác phẩm chờ duyệt" count={pending.length}>
          <DataTable
            columns={[
              { label: 'Tên tác phẩm', width: 52 },
              { label: 'Loại', width: 18, cls: 'optional' },
              { label: 'Trạng thái', width: 16 },
              { label: 'Thao tác', width: 14 },
            ]}
            rows={pending.map((t) => [
              <div className="song-info" key={t.id}>
                <Artwork item={t} />
                <button type="button" className="cut title-link" onClick={() => onInspectTrack(t.id)}>
                  {t.name}
                </button>
              </div>,
              t.kind,
              <StatusTag key="st" code={t.status} />,
              <button key="act" type="button" className="btn small" onClick={() => onInspectTrack(t.id)}>
                Chi tiết
              </button>,
            ])}
          />
        </SectionBlock>
      ) : null}
      {removed.length ? (
        <SectionBlock title="Bài bị gỡ / từ chối" count={removed.length}>
          <DataTable
            columns={[
              { label: 'Tên tác phẩm', width: 40 },
              { label: 'Lý do', width: 32, cls: 'medium' },
              { label: 'Trạng thái', width: 14 },
              { label: 'Thao tác', width: 14 },
            ]}
            rows={removed.map((t) => [
              <button key={t.id} type="button" className="cut title-link" onClick={() => onInspectTrack(t.id)}>
                {t.name}
              </button>,
              t.note || '—',
              <StatusTag key="st" code={t.status} />,
              <button key="act" type="button" className="btn small" onClick={() => onInspectTrack(t.id)}>
                Chi tiết
              </button>,
            ])}
          />
        </SectionBlock>
      ) : null}
      <ArtistModal key={editing?.id || 'none'} artist={editing} onClose={() => setEditing(null)} />
      <ShareSongModal open={Boolean(shareTarget)} track={shareTarget} onClose={() => setShareTarget(null)} />
    </>
  );
}
