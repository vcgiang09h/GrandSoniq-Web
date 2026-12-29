import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { PageHeader, StatusTag, TierPill } from '@/components/StatusTag';
import { BannerAttachmentViewer } from '@/features/editorial/BannerAttachmentViewer';
import { isRemoteMediaUrl } from '@/lib/repositories/converters';
import { useDemoStore } from '@/lib/useDemoStore';
import { CLOUDINARY_FOLDERS } from '@/lib/cloudinary';
import { uid } from '@/lib/format';
import type { BannerTargetType, HomeBanner } from '@/lib/types';

function targetLabel(type: BannerTargetType): string {
  switch (type) {
    case 'news':
      return 'TIN TỨC';
    case 'playlist':
      return 'PLAYLIST';
    case 'album':
      return 'ALBUM';
    case 'artist':
      return 'NGHỆ SĨ';
    default:
      return 'BÀI HÁT';
  }
}

function isImageAttachment(name: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg)(?:$|[?#])/i.test(name);
}

export function BannersPage() {
  const { role } = useAuth();
  const { data, mediaURLs, createBanner, toggleBanner, deleteBanner, saveFiles } = useDemoStore();
  const canEdit = role === 'editor' || role === 'admin';

  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<HomeBanner | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [targetType, setTargetType] = useState<BannerTargetType>('news');
  const [attachment, setAttachment] = useState('');
  const [attachFile, setAttachFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const resolveAttachmentSrc = (name: string): string => {
    if (isRemoteMediaUrl(name)) return name;
    return mediaURLs.get(name) || '';
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const tt = title.trim();
    if (!tt) {
      setError('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      let nextAttachment = attachment.trim();
      if (attachFile) {
        if (attachFile.size > 15 * 1024 * 1024) {
          throw new Error('Tệp đính kèm cần nhỏ hơn 15 MB.');
        }
        const key = uid();
        const uploaded = await saveFiles([[key, attachFile]], CLOUDINARY_FOLDERS.bannerAttachments);
        nextAttachment = uploaded.get(key) ?? key;
      }
      createBanner(tt, subtitle.trim(), targetType, nextAttachment, role);
      setOpen(false);
      setTitle('');
      setSubtitle('');
      setAttachment('');
      setAttachFile(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu banner.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Banner trang chủ"
        actions={
          canEdit ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setError('');
                setAttachFile(null);
                setOpen(true);
              }}
            >
              <Icon name="plus" />
              Thêm banner
            </button>
          ) : undefined
        }
      />
      <p className="role-note">
        Quản lý banner tin tức, bài hát, album và playlist nổi bật. Banner không có ảnh tự động hiển thị nền đồ họa động.
      </p>
      <div className="banner-grid">
        {data.banners.map((b, idx) => {
          const src = b.hasAttachment ? resolveAttachmentSrc(b.attachmentName) : '';
          const hasImg = Boolean(src) && isImageAttachment(b.attachmentName);
          return (
            <article key={b.id} className="banner-card">
              <button
                type="button"
                className={`dynamic-banner tone-${idx % 3}`}
                onClick={() => setViewing(b)}
              >
                {hasImg ? <img className="dynamic-banner-img" alt="" src={src} /> : null}
                <div className="dynamic-banner-copy">
                  <TierPill tone={b.active ? 'lime' : ''}>{targetLabel(b.targetType)}</TierPill>
                  <strong>{b.title}</strong>
                  {b.subtitle ? <small>{b.subtitle}</small> : null}
                </div>
              </button>
              <header style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <StatusTag code={b.active ? 'active' : 'draft'} />
                {b.hasAttachment ? <TierPill>Đính kèm</TierPill> : null}
              </header>
              <div className="tools row-actions-inline">
                <button type="button" className="btn small" onClick={() => setViewing(b)}>
                  Xem chi tiết
                </button>
                {canEdit ? (
                  <RowMenu
                    items={[
                      { label: b.active ? 'Ẩn banner' : 'Hiện banner', onClick: () => toggleBanner(b.id, role) },
                      { label: 'Xóa banner', danger: true, onClick: () => deleteBanner(b.id, role) },
                    ]}
                  />
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      <DialogModal open={open} title="Tạo banner trang chủ" onClose={() => setOpen(false)} busy={busy}>
        <form onSubmit={(e) => void handleSave(e)}>
          <div className="form-grid">
            <label className="field">
              Tiêu đề
              <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
            </label>
            <label className="field">
              Mô tả ngắn
              <input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={160} />
            </label>
            <label className="field">
              Loại nội dung
              <select value={targetType} onChange={(e) => setTargetType(e.target.value as BannerTargetType)}>
                <option value="news">Tin tức</option>
                <option value="song">Bài hát</option>
                <option value="album">Album</option>
                <option value="playlist">Playlist</option>
                <option value="artist">Nghệ sĩ</option>
              </select>
            </label>
            <label className="field">
              Tải tệp đính kèm (Ảnh, PDF, DOCX, TXT, CSV...)
              <input
                type="file"
                accept="image/*,.pdf,.doc,.docx,.txt,.md,.csv,.xlsx,.xls"
                onChange={(e) => {
                  const file = e.target.files?.[0] || null;
                  setAttachFile(file);
                }}
              />
              {attachFile ? <span className="sub">Đã chọn: {attachFile.name}</span> : null}
            </label>
            <label className="field">
              Hoặc link ảnh / tệp đính kèm (HTTPS)
              <input
                value={attachment}
                onChange={(e) => setAttachment(e.target.value)}
                placeholder="https://... (để trống để dùng banner động)"
                maxLength={500}
              />
            </label>
          </div>
          {error ? (
            <p className="error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="modal-actions">
            <button type="button" className="btn" disabled={busy} onClick={() => setOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? 'Đang tải...' : 'Lưu banner'}
            </button>
          </div>
        </form>
      </DialogModal>

      <DialogModal open={!!viewing} title={viewing ? viewing.title : ''} onClose={() => setViewing(null)}>
        {viewing ? (
          (() => {
            const viewSrc = viewing.hasAttachment ? resolveAttachmentSrc(viewing.attachmentName) : '';
            return (
              <div className="form-grid">
                <div className="dynamic-banner tone-0">
                  {viewSrc && isImageAttachment(viewing.attachmentName) ? (
                    <img className="dynamic-banner-img" alt="" src={viewSrc} />
                  ) : null}
                  <div className="dynamic-banner-copy">
                    <TierPill tone={viewing.active ? 'lime' : ''}>{targetLabel(viewing.targetType)}</TierPill>
                    <strong>{viewing.title}</strong>
                    {viewing.subtitle ? <small>{viewing.subtitle}</small> : null}
                  </div>
                </div>
                {viewSrc ? (
                  <BannerAttachmentViewer title={viewing.title} src={viewSrc} fileName={viewing.attachmentName} />
                ) : viewing.hasAttachment ? (
                  <p className="sub">Tệp đính kèm: {viewing.attachmentName}</p>
                ) : null}
              </div>
            );
          })()
        ) : null}
      </DialogModal>
    </>
  );
}
