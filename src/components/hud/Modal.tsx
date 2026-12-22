import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useVisualViewport } from '@/hooks/useVisualViewport';
import { HudPanel } from './HudPanel';

interface Props {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  wide?: boolean;
  /** Pin to the top of the visible viewport on mobile (ideal for search/pickers). */
  align?: 'center' | 'top';
  /** Let the modal body stretch to fill the unobstructed height above the keyboard
   * so internal result lists can scroll via flex-1 instead of fixed vh caps. */
  fillHeight?: boolean;
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  align = 'center',
  fillHeight = false,
}: Props) {
  const { height, offsetTop, keyboardOpen } = useVisualViewport(open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    // Lock background scroll while the modal is up (nested modals restore
    // the value they found, so the outermost close unlocks).
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const pinTop = align === 'top' || keyboardOpen;
  // Constrain the backdrop to the actual visual viewport so on mobile browsers
  // (especially iOS Safari) the modal and its scrollable results stay entirely
  // above the virtual keyboard instead of getting buried behind it.
  const viewportStyle: React.CSSProperties =
    height > 0
      ? {
          top: `${offsetTop}px`,
          height: `${height}px`,
          background: 'rgba(2,4,9,0.9)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
        }
      : {
          top: 0,
          bottom: 0,
          background: 'rgba(2,4,9,0.9)',
          backdropFilter: 'blur(4px)',
          WebkitBackdropFilter: 'blur(4px)',
        };

  // Portal to <body> so the overlay escapes any parent stacking context
  // (HudPanel wrappers use z-index) and truly covers the page.
  return createPortal(
    <div
      data-modal-backdrop
      className={`fixed inset-x-0 z-[100] flex justify-center p-2.5 sm:items-center sm:p-4 ${
        pinTop ? 'items-start' : 'items-center'
      }`}
      style={viewportStyle}
      onClick={onClose}
    >
      <HudPanel
        className={`flex max-h-full w-full flex-col overflow-hidden p-4 sm:p-5 ${
          fillHeight ? 'h-full sm:h-[min(82vh,680px)]' : ''
        } ${wide ? 'max-w-3xl' : 'max-w-md'}`}
        contentClassName="flex min-h-0 flex-1 flex-col"
        glow
        solid
      >
        <div
          className="flex min-h-0 flex-1 flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {title && (
            <div className="mb-3 flex shrink-0 items-center justify-between gap-2 sm:mb-4">
              <h3 className="min-w-0 truncate text-sm text-[var(--cyan)]">{title}</h3>
              <button
                onClick={onClose}
                className="mono flex h-8 w-8 shrink-0 items-center justify-center rounded-[3px] border border-[var(--line)] text-[var(--ink-dim)] hover:text-[var(--cyan)]"
                aria-label="Close"
              >
                ✕
              </button>
            </div>
          )}
          <div
            className={
              fillHeight
                ? 'flex min-h-0 flex-1 flex-col'
                : 'min-h-0 flex-1 overflow-y-auto overscroll-contain'
            }
          >
            {children}
          </div>
        </div>
      </HudPanel>
    </div>,
    document.body,
  );
}
