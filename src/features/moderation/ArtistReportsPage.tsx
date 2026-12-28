import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { DataTable } from '@/components/DataTable';
import { DialogModal, InfoList } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { RowMenu } from '@/components/RowMenu';
import { PageHeader, StatusTag } from '@/components/StatusTag';
import { useDemoStore } from '@/lib/useDemoStore';
import type { ArtistReport } from '@/lib/types';

export function ArtistReportsPage({ onInspectTrack }: { onInspectTrack?: (trackId: string) => void }) {
  const { role, activeArtistId, activePublisherId } = useAuth();
  const { data, submitArtistReport, resolveArtistReport } = useDemoStore();
  const isArtist = role === 'artist';

  const pubSongs = data.tracks.filter((t) =>
    isArtist
      ? t.artist === activeArtistId && t.kind === 'Bài hát'
      : t.publisher === activePublisherId && t.kind === 'Bài hát'
  );
  const [submitOpen, setSubmitOpen] = useState(false);
  const [songId, setSongId] = useState(pubSongs[0]?.id || '');
  const [reason, setReason] = useState('');
  const [submitErr, setSubmitErr] = useState('');

  const [resolving, setResolving] = useState<ArtistReport | null>(null);
  const [reply, setReply] = useState('');
  const [replyErr, setReplyErr] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const tr = reason.trim();
    if (!tr) {
      setSubmitErr('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    submitArtistReport(songId || pubSongs[0]?.id || '', tr, role);
    setSubmitOpen(false);
    setReason('');
    setSubmitErr('');
  };

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolving) return;
    const tr = reply.trim();
    if (!tr) {
      setReplyErr('Hãy nhập đầy đủ nội dung bắt buộc.');
      return;
    }
    resolveArtistReport(resolving.id, tr, role);
    setResolving(null);
    setReply('');
    setReplyErr('');
  };

  return (
    <>
      <PageHeader
        title="Yêu cầu chỉnh sửa"
        actions={
          isArtist ? (
            <button
              type="button"
              className="btn primary"
              onClick={() => {
                setSongId(pubSongs[0]?.id || '');
                setReason('');
                setSubmitErr('');
                setSubmitOpen(true);
              }}
            >
              <Icon name="edit" />
              Gửi yêu cầu sửa
            </button>
          ) : undefined
        }
      />
      <p className="role-note">
        {isArtist
          ? 'Gửi yêu cầu tới nhà phát hành khi cần chỉnh sửa thông tin bài hát, người thực hiện hoặc lời nhạc.'
          : 'Tiếp nhận và phản hồi các yêu cầu chỉnh sửa từ nghệ sĩ.'}
      </p>
      <DataTable
        columns={
          role === 'admin'
            ? [
                { label: 'Mã', width: 12 },
                { label: 'Bài hát', width: 24 },
                { label: 'Lý do', width: 30, cls: 'medium' },
                { label: 'Trạng thái', width: 16 },
                { label: 'Thao tác', width: 18 },
              ]
            : [
                { label: 'Bài hát', width: 28 },
                { label: 'Lý do', width: 36, cls: 'medium' },
                { label: 'Trạng thái', width: 18 },
                { label: 'Thao tác', width: 18 },
              ]
        }
        rows={data.artistReports.map((r) => [
          ...(role === 'admin' ? [<b key={r.id}>{r.id}</b>] : []),
          <b key="song">{r.songTitle}</b>,
          <span key="rs">
            {r.reason}
            {r.reply ? (
              <>
                <br />
                <small className="sub">Phản hồi: {r.reply}</small>
              </>
            ) : null}
          </span>,
          <StatusTag key="st" code={r.status} />,
          <div key="act" className="row-actions-inline">
            {!isArtist && r.status === 'open' ? (
              <button
                type="button"
                className="btn small primary"
                onClick={() => {
                  setResolving(r);
                  setReply('');
                  setReplyErr('');
                }}
              >
                Phản hồi
              </button>
            ) : null}
            <RowMenu
              items={[
                ...(!isArtist && r.status === 'open'
                  ? [
                      {
                        label: 'Phản hồi yêu cầu',
                        onClick: () => {
                          setResolving(r);
                          setReply('');
                          setReplyErr('');
                        },
                      },
                    ]
                  : []),
                ...(r.songId && onInspectTrack
                  ? [{ label: 'Mở chi tiết bài hát', onClick: () => onInspectTrack(r.songId) }]
                  : []),
              ]}
            />
          </div>,
        ])}
      />

      <DialogModal open={submitOpen} title="Gửi yêu cầu chỉnh sửa tới nhà phát hành" onClose={() => setSubmitOpen(false)}>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <label className="field">
              Bài hát
              <select value={songId} onChange={(e) => setSongId(e.target.value)}>
                {pubSongs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Lý do cần chỉnh sửa
              <textarea maxLength={400} required value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
          </div>
          {submitErr ? <p className="error" role="alert">{submitErr}</p> : null}
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setSubmitOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn primary">
              Gửi yêu cầu
            </button>
          </div>
        </form>
      </DialogModal>

      <DialogModal
        open={!!resolving}
        title={
          resolving
            ? role === 'admin'
              ? `Phản hồi yêu cầu ${resolving.id}`
              : `Phản hồi yêu cầu · ${resolving.songTitle}`
            : ''
        }
        onClose={() => setResolving(null)}
      >
        {resolving ? (
          <form onSubmit={handleResolve}>
            <div className="form-grid">
              <InfoList
                rows={[
                  ['Bài hát', resolving.songTitle],
                  ['Lý do', resolving.reason],
                ]}
              />
              <label className="field">
                Nội dung phản hồi
                <textarea maxLength={400} required value={reply} onChange={(e) => setReply(e.target.value)} />
              </label>
            </div>
            {replyErr ? <p className="error" role="alert">{replyErr}</p> : null}
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setResolving(null)}>
                Hủy
              </button>
              <button type="submit" className="btn primary">
                Hoàn tất
              </button>
            </div>
          </form>
        ) : null}
      </DialogModal>
    </>
  );
}
