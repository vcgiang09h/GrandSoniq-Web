import type { IconName } from '@/lib/types';

interface IconProps {
  name: IconName;
  className?: string;
}

export function Icon({ name, className = 'icon' }: IconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {renderPath(name)}
    </svg>
  );
}

function renderPath(name: IconName) {
  switch (name) {
    case 'check':
      return <path d="m5 12 4 4L19 6" />;
    case 'volume':
      return <path d="m11 4-6 5H2v6h3l6 5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />;
    case 'mute':
      return <path d="m11 4-6 5H2v6h3l6 5zM16 9l6 6m0-6-6 6" />;
    case 'loop':
      return <path d="m15 2 3 3-3 3M18 5H7a4 4 0 0 0-4 4v3m6 10-3-3 3-3M6 19h11a4 4 0 0 0 4-4v-3" />;
    case 'queue':
      return (
        <>
          <path d="M3 5h18M3 11h11M3 17h8m9-6v7" />
          <ellipse cx="17.5" cy="18" rx="2.5" ry="2" />
        </>
      );
    case 'globe':
      return (
        <>
          <circle cx="12" cy="12" r="9.4" />
          <ellipse cx="12" cy="12" rx="4" ry="9.4" />
          <path d="M2.6 12h18.8" />
        </>
      );
    case 'backTop':
      return <path d="M12 20V4m-7 7 7-7 7 7" />;
    case 'chevron':
      return <path d="m9 5 7 7-7 7" />;
    case 'arrow':
      return <path d="M4 12h16m-7-7 7 7-7 7" />;
    case 'outward':
      return <path d="M5 19 19 5M6 5h13v13" />;
    case 'logout':
      return <path d="M10 4H4v16h6m-1-8h12m-5-5 5 5-5 5" />;
    case 'grid':
      return (
        <>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </>
      );
    case 'people':
      return (
        <>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 5a3.5 3.5 0 0 1 0 7m2 3a5 5 0 0 1 4 5" />
        </>
      );
    case 'shield':
      return (
        <>
          <path d="M12 2 3.8 5.4V11c0 5 3.5 8.5 8.2 11 4.7-2.5 8.2-6 8.2-11V5.4Z" />
          <path d="m8.5 12 2.4 2.2 4.8-5" />
        </>
      );
    case 'mic':
      return (
        <>
          <rect x="9" y="2" width="6" height="13" rx="3" />
          <path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3" />
        </>
      );
    case 'edit':
      return <path d="m4 16 13-13 4 4L8 20l-5 1Zm10-10 4 4M14 21h7" />;
    case 'box':
      return <path d="M3 7 12 2l9 5v10l-9 5-9-5Zm0 0 9 5 9-5m-9 5v10M8 4l9 5" />;
    case 'search':
      return (
        <>
          <circle cx="10.5" cy="10.5" r="7" />
          <path d="m16 16 5 5" />
        </>
      );
    case 'bell':
      return <path d="M5 10a7 7 0 0 1 14 0c0 5 2 5 2 7H3c0-2 2-2 2-7m5 10a2.5 2.5 0 0 0 4 0" />;
    case 'music':
      return (
        <>
          <path d="M9 18V6l12-3v12M9 10l12-3" />
          <ellipse cx="5.5" cy="18.5" rx="3.5" ry="2.8" />
          <ellipse cx="17.5" cy="15.5" rx="3.5" ry="2.8" />
        </>
      );
    case 'card':
      return (
        <>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20M6 15h4" />
        </>
      );
    case 'report':
      return <path d="M5 22V4c5-5 9 4 15 0v10c-6 4-10-5-15 0" />;
    case 'clock':
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 6v6l4 3" />
        </>
      );
    case 'controls':
      return (
        <>
          <path d="M4 7h6m4 0h6M4 17h9m4 0h3" />
          <circle cx="12" cy="7" r="2" />
          <circle cx="15" cy="17" r="2" />
        </>
      );
    case 'calendar':
      return (
        <>
          <rect x="3" y="5" width="18" height="16" rx="2" />
          <path d="M3 10h18M8 3v4m8-4v4" />
        </>
      );
    case 'down':
      return <path d="m6 9 6 6 6-6" />;
    case 'download':
      return <path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" />;
    case 'wave':
      return <path d="M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4" strokeWidth="2.3" />;
    case 'growth':
      return <path d="m3 17 6-6 4 4 8-9m-7 0h7v7" />;
    case 'play':
      return <path fill="currentColor" stroke="none" d="M6 3.6v16.8L20 12Z" />;
    case 'pause':
      return <path strokeWidth="4" d="M8 5v14M16 5v14" />;
    case 'prev':
      return <path fill="currentColor" d="M5 5v14m14-14L8 12l11 7Z" />;
    case 'next':
      return <path fill="currentColor" d="M19 5v14M5 5l11 7-11 7Z" />;
    case 'close':
      return <path d="M5 5l14 14M5 19 19 5" />;
    case 'plus':
      return <path d="M4 12h16M12 4v16" />;
    case 'menu':
      return <path d="M3 6h18M3 12h18M3 18h18" />;
    case 'disc':
      return (
        <>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6.5 12A5.5 5.5 0 0 1 12 6.5" />
        </>
      );
    case 'chart':
      return <path d="M4 20V9m5 11V4m6 16v-6m5 6V7" />;
    case 'headphones':
      return (
        <>
          <path d="M3 17v-5a9 9 0 0 1 18 0v5" />
          <rect x="3" y="13" width="4" height="7" rx="1.5" />
          <rect x="17" y="13" width="4" height="7" rx="1.5" />
        </>
      );
    case 'up':
      return <path d="m6 15 6-6 6 6" />;
    case 'sparkles':
      return (
        <>
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9Z" />
          <path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z" />
        </>
      );
    case 'heart':
      return (
        <path d="M12 20.4s-7.4-4.6-9.3-9.1C1.3 7.8 3.6 4.5 7 4.5c2 0 3.6 1 5 2.7 1.4-1.7 3-2.7 5-2.7 3.4 0 5.7 3.3 4.3 6.8-1.9 4.5-9.3 9.1-9.3 9.1Z" />
      );
    case 'timer':
      return (
        <>
          <circle cx="12" cy="13" r="8" />
          <path d="M12 9v4l2.8 1.8M9 2h6m-3 0v3" />
        </>
      );
    case 'share':
      return (
        <>
          <circle cx="18" cy="5" r="2.5" />
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="18" cy="19" r="2.5" />
          <path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" />
        </>
      );
    case 'crown':
      return <path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4Zm2 3h14" />;
    case 'comment':
      return <path d="M21 12a8 8 0 0 1-8 8H7l-4 2 1.2-3.8A8 8 0 1 1 21 12Z" />;
    case 'lock':
      return (
        <>
          <rect x="4" y="10" width="16" height="11" rx="2.5" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </>
      );
    case 'panelRight':
      return (
        <>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="M14 4v16" />
        </>
      );
  }
}
