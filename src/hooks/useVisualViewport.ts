import { useEffect, useState } from 'react';

export interface VisualViewportState {
  /** Visible viewport height in CSS px (shrinks when the mobile keyboard opens). */
  height: number;
  /** Vertical offset of the visual viewport relative to the layout viewport (iOS Safari pan). */
  offsetTop: number;
  /** True while a soft mobile keyboard is likely open. */
  keyboardOpen: boolean;
}

const KEYBOARD_THRESHOLD_PX = 120;

function isTextInputElement(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    if (el.readOnly || el.disabled) return false;
    const nonKeyboard = new Set([
      'button',
      'checkbox',
      'color',
      'file',
      'hidden',
      'image',
      'radio',
      'range',
      'reset',
      'submit',
    ]);
    return !nonKeyboard.has(el.type);
  }
  return (el as HTMLElement).isContentEditable === true;
}

function readViewport(baselineHeight: number): VisualViewportState {
  if (typeof window === 'undefined') {
    return { height: 0, offsetTop: 0, keyboardOpen: false };
  }
  const vv = window.visualViewport;
  const height = Math.round(vv?.height ?? window.innerHeight);
  const offsetTop = Math.round(vv?.offsetTop ?? 0);
  // iOS Safari shrinks visualViewport.height while window.innerHeight stays full;
  // Android Chrome (with resizes-content) may shrink window.innerHeight itself.
  const layoutDelta = window.innerHeight - height;
  const baselineDelta = baselineHeight - height;
  const focused = isTextInputElement(document.activeElement);
  const keyboardOpen =
    layoutDelta > KEYBOARD_THRESHOLD_PX ||
    (focused && baselineDelta > KEYBOARD_THRESHOLD_PX);
  return { height, offsetTop, keyboardOpen };
}

/**
 * Tracks the browser's visual viewport (the unobstructed area above any on-screen
 * keyboard) and whether a virtual keyboard is currently open.
 */
export function useVisualViewport(enabled = true): VisualViewportState {
  const [state, setState] = useState<VisualViewportState>(() =>
    readViewport(typeof window !== 'undefined' ? window.innerHeight : 0),
  );

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    // Remember the tallest seen height per orientation so we can still detect
    // keyboard open on Android browsers where window.innerHeight shrinks too.
    let lastWidth = window.innerWidth;
    let baselineHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);

    const update = () => {
      if (Math.abs(window.innerWidth - lastWidth) > 50) {
        // Orientation changed — reset baseline.
        lastWidth = window.innerWidth;
        baselineHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
      } else {
        const curFull = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
        if (!isTextInputElement(document.activeElement) && curFull > baselineHeight) {
          baselineHeight = curFull;
        }
      }
      const next = readViewport(baselineHeight);
      setState((prev) =>
        prev.height === next.height &&
        prev.offsetTop === next.offsetTop &&
        prev.keyboardOpen === next.keyboardOpen
          ? prev
          : next,
      );
    };

    update();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, [enabled]);

  return state;
}
