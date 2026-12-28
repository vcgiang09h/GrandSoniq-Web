import { useEffect, useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { canModerateRole } from '@/auth/permissions';
import { Artwork, InitialAvatar, PlayArt } from '@/components/Artwork';
import { DataTable, SearchField } from '@/components/DataTable';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { EmptyState, PageHeader, SectionBlock, StatusTag } from '@/components/StatusTag';
import { useAudio } from '@/lib/useAudio';
import { useDemoStore } from '@/lib/useDemoStore';
import { formatDate, matchText, uid } from '@/lib/format';
import type { Artist } from '@/lib/types';
import { MediaHero } from '@/features/overview/StudioBlocks';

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
        const remoteUrls = await saveFiles([[nextCover, coverFile]]);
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

export function ArtistsPage() {
  const { query, setQuery } = useAuth();
  const { data } = useDemoStore();
  const [editing, setEditing] = useState<Artist | null>(null);

  const filtered = data.artists.filter((a) => matchText(query, a.name));

  return (
    <>
      <PageHeader title="Nghệ sĩ" actions={<SearchField placeholder="Tìm nghệ sĩ" value={query} onChange={setQuery} />} />
      {filtered.length ? (
        <div className="person-grid">
          {filtered.map((a) => (
            <section key={a.id}>
              {a.hasRealAvatar === false ? <InitialAvatar name={a.name} size={64} /> : <Artwork item={a} />}
              <h3 className="cut">{a.name}</h3>
              <span className="sub">
                {a.verified ? 'Đã xác minh' : 'Chưa xác minh'} · {data.tracks.filter((t) => t.artist === a.id).length} tác phẩm
              </span>
              <button type="button" className="btn small" onClick={() => setEditing(a)}>
                <Icon name="edit" />
                Sửa hồ sơ
              </button>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState />
      )}
      <ArtistModal key={editing?.id || 'none'} artist={editing} onClose={() => setEditing(null)} />
    </>
  );
}

export function ProfilePage({ onInspectTrack }: { onInspectTrack: (trackId: string) => void }) {
  const { role, activeArtistId } = useAuth();
  const { data, artistName, companyName } = useDemoStore();
  const { playTrack } = useAudio();
  const [editing, setEditing] = useState<Artist | null>(null);
  const person = data.artists.find((a) => a.id === activeArtistId) || data.artists[0];
  const published = data.tracks
    .filter((t) => t.artist === activeArtistId && t.status === 'approved' && t.kind === 'Bài hát')
    .sort((a, b) => b.created - a.created);
  const pending = data.tracks.filter(
    (t) => t.artist === activeArtistId && (t.status === 'pending' || t.status === 'ready')
  );
  const removed = data.tracks.filter(
    (t) => t.artist === activeArtistId && (t.status === 'removed' || t.status === 'rejected')
  );

  if (!person) {
    return (
      <>
        <PageHeader title="Hồ sơ nghệ sĩ" />
        <EmptyState />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Hồ sơ nghệ sĩ" />
      <MediaHero
        item={person}
        label={person.verified ? 'Đã xác minh' : 'Hồ sơ'}
        title={person.name}
        description={person.bio}
        controls={
          <button type="button" className="btn primary" onClick={() => setEditing(person)}>
            <Icon name="edit" />
            Chỉnh hồ sơ
          </button>
        }
      />
      <SectionBlock title="Bài hát mới nhất">
        <DataTable
          columns={[
            { label: '#', width: 7 },
            { label: 'Tên bài hát', width: 32 },
            { label: 'Nhà phát hành', width: 20, cls: 'medium' },
            { label: 'Ngày cập nhật', width: 15, cls: 'optional' },
            { label: 'Trạng thái', width: 13, cls: 'medium' },
            { label: 'Thao tác', width: 13 },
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
            companyName(t),
            formatDate(t.created),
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
        <SectionBlock title="Tác phẩm chờ duyệt">
          <DataTable
            columns={[
              { label: 'Tên tác phẩm', width: 40 },
              { label: 'Loại', width: 14, cls: 'optional' },
              { label: 'Ngày gửi', width: 18, cls: 'medium' },
              { label: 'Trạng thái', width: 14 },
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
              formatDate(t.created),
              <StatusTag key="st" code={t.status} />,
              <button key="act" type="button" className="btn small" onClick={() => onInspectTrack(t.id)}>
                Chi tiết
              </button>,
            ])}
          />
        </SectionBlock>
      ) : null}
      {removed.length ? (
        <SectionBlock title="Bài bị gỡ / từ chối">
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
    </>
  );
}
