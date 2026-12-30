import { useRef } from "react";
import { useAuth } from "@/auth/useAuth";
import { InitialAvatar } from "@/components/Artwork";
import { Icon } from "@/components/Icons";

export function IntroHeader({
  searchValue,
  onSearchChange,
  onSearchSubmit,
  onSearchClear,
  onGoHome,
  onJumpSection,
  hasPlaylists,
  hasPerformers,
}: {
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onSearchClear: () => void;
  onGoHome: () => void;
  onJumpSection: (id: string) => void;
  hasPlaylists: boolean;
  hasPerformers: boolean;
}) {
  const { role, firebaseUser, navigate, openAccessModal } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);

  return (
    <header className="intro-topbar">
      <div className="intro-topbar-inner">
        <a
          className="intro-wordmark"
          href="#intro-top"
          onClick={(e) => {
            e.preventDefault();
            onGoHome();
          }}
        >
          <img alt="" src="/assets/logo.png" />
          <span>GrandSoniq</span>
        </a>

        <form
          role="search"
          className="intro-search"
          autoComplete="off"
          onSubmit={(e) => {
            e.preventDefault();
            inputRef.current?.blur();
            onSearchSubmit();
          }}
        >
          <button
            type="button"
            className="icon-btn"
            aria-label="Tìm kiếm"
            onClick={() => inputRef.current?.focus()}
          >
            <Icon name="search" />
          </button>
          <input
            ref={inputRef}
            id="lookup"
            type="search"
            value={searchValue}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                onSearchClear();
              }
            }}
            aria-label="Tìm bài hát, nghệ sĩ hoặc thể loại"
            placeholder="Tìm bài hát, nghệ sĩ, thể loại..."
            maxLength={100}
            enterKeyHint="search"
          />
          {searchValue ? (
            <button
              type="button"
              className="icon-btn intro-search-clear"
              aria-label="Xóa tìm kiếm"
              onClick={() => {
                onSearchClear();
                inputRef.current?.focus({ preventScroll: true });
              }}
            >
              <Icon name="close" />
            </button>
          ) : null}
        </form>

        <nav className="intro-links" aria-label="Khám phá">
          <a
            href="#browse"
            onClick={(e) => {
              e.preventDefault();
              onJumpSection("browse");
            }}
          >
            Bài hát
          </a>
          {hasPlaylists ? (
            <a
              href="#playlists"
              onClick={(e) => {
                e.preventDefault();
                onJumpSection("playlists");
              }}
            >
              Playlist
            </a>
          ) : null}
          {hasPerformers ? (
            <a
              href="#performers"
              onClick={(e) => {
                e.preventDefault();
                onJumpSection("performers");
              }}
            >
              Nghệ sĩ
            </a>
          ) : null}
        </nav>

        <div className="intro-topbar-actions">
          {firebaseUser ? (
            <button
              type="button"
              className="btn primary small intro-login"
              onClick={() => navigate("home", role)}
            >
              <InitialAvatar
                name={firebaseUser.displayName}
                src={firebaseUser.photoURL}
                size={22}
              />
              <span>Vào ứng dụng</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn primary intro-login"
              onClick={() => openAccessModal()}
            >
              Đăng nhập
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
