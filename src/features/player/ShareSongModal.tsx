import { useState } from 'react';
import { Artwork } from '@/components/Artwork';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { buildSongShareText, buildSongShareUrl, canUseNativeShare } from '@/lib/shareLinks';
import { useDemoStore } from '@/lib/useDemoStore';
import type { Track } from '@/lib/types';

export function ShareSongModal({
  open,
  track,
  onClose,
}: {
  open: boolean;
  track: Track | null | undefined;
  onClose: () => void;
}) {
  const { artistName, showToast } = useDemoStore();
  const [copiedLink, setCopiedLink] = useState(false);

  if (!track) {
    return <DialogModal open={false} title="" onClose={onClose} children={null} />;
  }

  const artist = artistName(track);
  const shareUrl = buildSongShareUrl(track.id);
  const shareText = buildSongShareText(track, artist);
  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(`${shareText}\n${shareUrl}`);

  const copyText = async (value: string, okMsg: string, markLink = false) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (markLink) {
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    }
    showToast(okMsg);
  };

  const handleNativeShare = async () => {
    if (!canUseNativeShare()) return;
    try {
      await navigator.share({ title: track.name, text: shareText, url: shareUrl });
    } catch {
      // User cancelled share dialog
    }
  };

  const openExternal = (url: string) => {
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <DialogModal open={open} title="Chia sẻ bài hát" onClose={onClose}>
      <div className="form-grid">
        <div className="share-song-preview">
          <Artwork item={track} />
          <div className="grow">
            <b className="cut">{track.name}</b>
            <small className="sub cut">{artist}</small>
            <small className="sub">{track.genre || 'GrandSoniq'}</small>
          </div>
        </div>

        <label className="field">
          Liên kết bài hát
          <div className="share-url-row">
            <input
              type="text"
              readOnly
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
            />
            <button
              type="button"
              className={`btn small ${copiedLink ? 'primary' : ''}`}
              onClick={() => void copyText(shareUrl, 'Đã sao chép liên kết bài hát!', true)}
            >
              <Icon name={copiedLink ? 'check' : 'share'} />
              {copiedLink ? 'Đã chép' : 'Sao chép'}
            </button>
          </div>
        </label>

        <div className="share-actions-grid">
          {canUseNativeShare() ? (
            <button type="button" className="btn primary" onClick={() => void handleNativeShare()}>
              <Icon name="share" />
              Chia sẻ nhanh
            </button>
          ) : null}
          <button
            type="button"
            className="btn"
            onClick={() => void copyText(`${shareText}\n${shareUrl}`, 'Đã sao chép nội dung chia sẻ!')}
          >
            Sao chép lời giới thiệu
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => openExternal(`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`)}
          >
            Facebook
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => openExternal(`https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(shareText)}`)}
          >
            Telegram
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => openExternal(`https://twitter.com/intent/tweet?text=${encodedText}`)}
          >
            X / Twitter
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => openExternal(`mailto:?subject=${encodeURIComponent(shareText)}&body=${encodedText}`)}
          >
            Email
          </button>
        </div>
      </div>
    </DialogModal>
  );
}
