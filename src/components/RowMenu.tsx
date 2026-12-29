import { useEffect, useRef, useState } from 'react';
import { MoreVertical } from 'lucide-react';

export interface RowMenuItem {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function RowMenu({
  items,
  label = 'Thao tác khác',
}: {
  items: RowMenuItem[];
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onClose = () => setOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onClose, true);
    window.addEventListener('resize', onClose);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onClose, true);
      window.removeEventListener('resize', onClose);
    };
  }, [open]);

  const visibleItems = items.filter(Boolean);
  if (!visibleItems.length) return null;

  return (
    <div className="row-menu" ref={wrapRef}>
      <button
        type="button"
        className="icon-btn row-menu-btn"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        title={label}
        onClick={(e) => {
          e.stopPropagation();
          if (!open && wrapRef.current) {
            const rect = wrapRef.current.getBoundingClientRect();
            const estMenuHeight = visibleItems.length * 40 + 24;
            const spaceBelow = window.innerHeight - rect.bottom - 96;
            const spaceAbove = rect.top - 96;
            setOpenUp(spaceBelow < estMenuHeight && spaceAbove > spaceBelow);
          }
          setOpen((v) => !v);
        }}
      >
        <MoreVertical size={16} strokeWidth={2} />
      </button>
      {open ? (
        <div className={`row-menu-pop ${openUp ? 'open-up' : ''}`.trim()} role="menu">
          {visibleItems.map((item, idx) => (
            <button
              key={`${item.label}-${idx}`}
              type="button"
              role="menuitem"
              className={`row-menu-item ${item.danger ? 'danger' : ''}`.trim()}
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                item.onClick();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
