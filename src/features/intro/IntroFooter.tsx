import { useState } from 'react';
import { useAuth } from '@/auth/useAuth';
import { DialogModal } from '@/components/DialogModal';
import { Icon } from '@/components/Icons';
import { resolveGenreCatalog } from '@/lib/genres';
import { useDemoStore } from '@/lib/useDemoStore';

export function IntroFooter({
  hasPlaylists = true,
  onJump,
  onBrowseMode,
  onBrowseGenre,
}: {
  hasPlaylists?: boolean;
  onJump: (id: string) => void;
  onBrowseMode: (mode: 'trending' | 'latest') => void;
  onBrowseGenre: (genre: string) => void;
}) {
  const { openAccessModal } = useAuth();
  const { data, publishedSongs } = useDemoStore();
  const [infoKey, setInfoKey] = useState<'about' | 'terms' | 'privacy' | null>(null);

  const genres = resolveGenreCatalog(data.genres, publishedSongs(), data.artists)
    .map((g) => g.name)
    .slice(0, 5);

  const bars = Array.from({ length: 50 }, (_, i) => {
    const x = 2 + i * 4;
    const h = 1.3 + Math.pow(Math.sin(i * 0.21), 2) * (0.65 + 0.35 * Math.sin(i * 1.76)) * (i < 30 ? 16 : 9);
    return { x, y1: (20 - h).toFixed(1), y2: (20 + h).toFixed(1), phase: `-${(i * 0.19).toFixed(2)}s` };
  });

  const infoContent = {
    about: {
      title: 'Về GrandSoniq',
      body: (
        <>
          <div className="note-gig" aria-hidden="true" />
          <p>
            GrandSoniq là nơi bạn khám phá nhạc Việt qua những bản phát hành mới, playlist chọn lọc và câu chuyện của từng
            nghệ sĩ.
          </p>
          <p>Từ chất indie pop hiện đại đến những bản ballad sâu lắng, mỗi giọng ca đều có một góc riêng trên GrandSoniq.</p>
        </>
      ),
    },
    terms: {
      title: 'Điều khoản sử dụng',
      body: (
        <>
          <p>
            Bản dùng thử GrandSoniq sử dụng nghệ sĩ, bài hát và số liệu minh họa. Các đoạn nhạc mẫu được tạo trực tiếp trên
            thiết bị của bạn.
          </p>
          <p>
            Chỉ thêm nhạc và hình ảnh mà bạn có quyền sử dụng. Các bản phát hành trong phiên bản này chỉ hiển thị trên trình
            duyệt của bạn.
          </p>
        </>
      ),
    },
    privacy: {
      title: 'Quyền riêng tư',
      body: (
        <>
          <p>
            Tệp nhạc, hình ảnh bạn thêm và các thay đổi trong bản dùng thử được lưu cục bộ trên trình duyệt. Trang này không
            gửi chúng tới máy chủ.
          </p>
          <p>
            Xóa dữ liệu trang web trong trình duyệt có thể xóa cả các bản thu và hình ảnh đã lưu. Hãy giữ một bản sao riêng
            của những tệp bạn muốn lưu lại.
          </p>
        </>
      ),
    },
  };

  return (
    <>
      <footer className="intro-footer" aria-label="GrandSoniq">
        <div className="footer-main">
          <div className="footer-brand">
            <a
              className="intro-wordmark"
              href="#intro-top"
              onClick={(e) => {
                e.preventDefault();
                onJump('intro-top');
              }}
            >
              <img alt="" src="/assets/logo.png" />
              GrandSoniq
            </a>
            <svg
              className="signature"
              viewBox="0 0 200 40"
              aria-hidden="true"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="2"
            >
              {bars.map((b, i) => (
                <line
                  key={i}
                  x1={b.x}
                  x2={b.x}
                  y1={b.y1}
                  y2={b.y2}
                  style={{ ['--phase' as string]: b.phase }}
                />
              ))}
            </svg>
          </div>
          <nav className="footer-column" aria-label="Khám phá âm nhạc">
            <h2>Khám phá</h2>
            <button type="button" onClick={() => onBrowseMode('trending')}>
              Đang thịnh hành
            </button>
            <button type="button" onClick={() => onBrowseMode('latest')}>
              Mới phát hành
            </button>
            {hasPlaylists ? (
              <a
                href="#playlists"
                onClick={(e) => {
                  e.preventDefault();
                  onJump('playlists');
                }}
              >
                Playlist chọn lọc
              </a>
            ) : null}
            <a
              href="#performers"
              onClick={(e) => {
                e.preventDefault();
                onJump('performers');
              }}
            >
              Nghệ sĩ nổi bật
            </a>
            <a
              href="#new-albums"
              onClick={(e) => {
                e.preventDefault();
                onJump('new-albums');
              }}
            >
              Album mới
            </a>
          </nav>
          {genres.length > 0 ? (
            <nav className="footer-column" aria-label="Thể loại nhạc">
              <h2>Thể loại</h2>
              {genres.map((genre) => (
                <button key={genre} type="button" onClick={() => onBrowseGenre(genre)}>
                  {genre}
                </button>
              ))}
            </nav>
          ) : null}
          <nav className="footer-column footer-creators" aria-label="Nhà sáng tạo">
            <h2>Nhà sáng tạo</h2>
            <button type="button" onClick={() => openAccessModal('artist')}>
              Dành cho nghệ sĩ
            </button>
            <button type="button" onClick={() => openAccessModal('publisher')}>
              Nhà phát hành
            </button>
          </nav>
          <a
            className="footer-up"
            href="#intro-top"
            aria-label="Về đầu trang"
            title="Về đầu trang"
            onClick={(e) => {
              e.preventDefault();
              onJump('intro-top');
            }}
          >
            <Icon name="backTop" />
          </a>
        </div>
        <div className="footer-fineprint">
          <small>© {new Date().getFullYear()} GrandSoniq</small>
          <nav aria-label="Thông tin GrandSoniq">
            <button type="button" onClick={() => setInfoKey('about')}>
              Về GrandSoniq
            </button>
            <button type="button" onClick={() => setInfoKey('terms')}>
              Điều khoản sử dụng
            </button>
            <button type="button" onClick={() => setInfoKey('privacy')}>
              Quyền riêng tư
            </button>
          </nav>
          <span className="footer-locale">
            <Icon name="globe" />
            Việt Nam · Tiếng Việt
          </span>
        </div>
      </footer>

      <DialogModal
        open={!!infoKey}
        title={infoKey ? infoContent[infoKey].title : ''}
        onClose={() => setInfoKey(null)}
      >
        <div className="footer-note">{infoKey ? infoContent[infoKey].body : null}</div>
      </DialogModal>
    </>
  );
}
