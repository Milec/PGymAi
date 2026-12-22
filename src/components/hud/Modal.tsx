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

// Reference-counted iOS-safe body scroll lock. Plain `overflow: hidden` does
// not stop iOS WebKit from panning the background page when an input inside a
// fixed modal is focused/re-focused, which otherwise shifts the modal downward
// into the keyboard on close/reopen.
let lockCount = 0;
let savedScrollY = 0;
let savedBodyStyles: {
  htmlOverflow: string;
  overflow: string;
  position: string;
  top: string;
  left: string;
  right: string;
  width: string;
} | null = null;

function lockBodyScroll() {
  lockCount += 1;
  if (lockCount > 1) return;
  savedScrollY = window.scrollY;
  const htmlStyle = document.documentElement.style;
  const { style } = document.body;
  savedBodyStyles = {
    htmlOverflow: htmlStyle.overflow,
    overflow: style.overflow,
    position: style.position,
    top: style.top,
    left: style.left,
    right: style.right,
    width: style.width,
  };
  htmlStyle.overflow = 'hidden';
  style.overflow = 'hidden';
  style.position = 'fixed';
  style.top = `-${savedScrollY}px`;
  style.left = '0';
  style.right = '0';
  style.width = '100%';
}

function unlockBodyScroll() {
  if (lockCount === 0) return;
  lockCount -= 1;
  if (lockCount > 0 || !savedBodyStyles) return;
  const htmlStyle = document.documentElement.style;
  const { style } = document.body;
  htmlStyle.overflow = savedBodyStyles.htmlOverflow;
  style.overflow = savedBodyStyles.overflow;
  style.position = savedBodyStyles.position;
  style.top = savedBodyStyles.top;
  style.left = savedBodyStyles.left;
  style.right = savedBodyStyles.right;
  style.width = savedBodyStyles.width;
  savedBodyStyles = null;
  if (savedScrollY > 0) window.scrollTo(0, savedScrollY);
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
  const { height, offsetTop, keyboardOpen } = useVisualViewport(open, {
    lockViewportPan: true,
  });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    lockBodyScroll();
    return () => {
      window.removeEventListener('keydown', onKey);
      unlockBodyScroll();
    };
  }, [open, onClose]);

  if (!open) return null;

  const pinTop = align === 'top' || keyboardOpen;
  // Constrain the backdrop to the actual visual viewport and respect safe-area
  // insets (iPhone Dynamic Island / status bar in standalone PWA mode) so the
  // modal and its scrollable results stay cleanly visible above the keyboard.
  const viewportStyle: React.CSSProperties = {
    ...(height > 0
      ? { top: `${offsetTop}px`, height: `${height}px` }
      : { top: 0, bottom: 0 }),
    background: 'rgba(2,4,9,0.9)',
    backdropFilter: 'blur(4px)',
    WebkitBackdropFilter: 'blur(4px)',
  };

  // Portal to <body> so the overlay escapes any parent stacking context
  // (HudPanel wrappers use z-index) and truly covers the page.
  return createPortal(
    <div
      data-modal-backdrop
      className={`fixed inset-x-0 z-[100] flex justify-center px-2.5 pt-[max(10px,env(safe-area-inset-top))] sm:items-center sm:p-4 ${
        keyboardOpen ? 'pb-2' : 'pb-[max(10px,env(safe-area-inset-bottom))]'
      } ${pinTop ? 'items-start' : 'items-center'}`}
      style={viewportStyle}
      onClick={onClose}
    >
      <HudPanel
        className={`flex max-h-full w-full flex-col overflow-hidden p-3.5 sm:p-5 ${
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
            <div className="mb-2.5 flex shrink-0 items-center justify-between gap-2 sm:mb-4">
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
