import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { canModerateRole } from '@/auth/permissions';
import { Artwork, InitialAvatar, PlayArt } from '@/components/Artwork';
import { DataTable, SearchField } from '@/components/DataTable';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { EmptyState, PageHeader, SectionBlock, StatusTag, TierPill } from '@/components/StatusTag';
import { ShareSongModal } from '@/features/player/ShareSongModal';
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
  const { query, setQuery } = useAuth();
  const { data } = useDemoStore();
  const [editing, setEditing] = useState<Artist | null>(null);

  const filtered = data.artists.filter((a) => matchText(query, a.name));

  return (
    <>
      <PageHeader title="Nghệ sĩ" actions={<SearchField placeholder="Tìm nghệ sĩ" value={query} onChange={setQuery} />} />
      {filtered.length ? (
        <div className="pub-roster-grid">
          {filtered.map((a) => (
            <article key={a.id} className="pub-artist-card">
              <button
                type="button"
                className="pub-artist-avatar"
                onClick={() => onOpenDetail?.({ type: 'artist', id: a.id })}
              >
                <InitialAvatar name={a.name} src={a.cover} size={96} />
              </button>
              <div className="pub-artist-name-row">
                <button
                  type="button"
                  className="title-link cut"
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
              <span className="sub">
                {data.tracks.filter((t) => t.artist === a.id).length} tác phẩm
              </span>
              <button type="button" className="btn small" onClick={() => setEditing(a)}>
                <Icon name="edit" />
                Sửa hồ sơ
              </button>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState />
      )}
      <ArtistModal key={editing?.id || 'none'} artist={editing} onClose={() => setEditing(null)} />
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
