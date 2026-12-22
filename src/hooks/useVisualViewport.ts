import { useEffect, useState } from 'react';

export interface VisualViewportState {
  /** Visible viewport height in CSS px (shrinks when the mobile keyboard opens). */
  height: number;
  /** Vertical offset of the visual viewport relative to the layout viewport (clamped). */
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
  const rawOffsetTop = Math.round(vv?.offsetTop ?? 0);
  // Clamp offsetTop so an iOS WebKit stale/overshot pan after closing and
  // reopening the keyboard can never push a fixed overlay down into the keyboard.
  const maxOffsetTop = Math.max(0, Math.round(window.innerHeight - height));
  const offsetTop = Math.max(0, Math.min(rawOffsetTop, maxOffsetTop));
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
export function useVisualViewport(
  enabled = true,
  options?: { lockViewportPan?: boolean },
): VisualViewportState {
  const lockViewportPan = options?.lockViewportPan ?? false;
  const [state, setState] = useState<VisualViewportState>(() =>
    readViewport(typeof window !== 'undefined' ? window.innerHeight : 0),
  );

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    // Remember the tallest seen height per orientation so we can still detect
    // keyboard open on Android browsers where window.innerHeight shrinks too.
    let lastWidth = window.innerWidth;
    let baselineHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
    const timers: number[] = [];
    let rafId: number | null = null;

    const update = (allowPanReset = true) => {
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
      // When a full-screen scroll-locked modal is open, cancel any spurious iOS
      // visual-viewport pan on keyboard reopen and re-sample on the next frame
      // (WebKit does not always fire visualViewport.scroll after scrollTo(0,0)).
      if (allowPanReset && lockViewportPan && next.offsetTop > 0) {
        window.scrollTo(0, 0);
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          update(false);
        });
      }
      setState((prev) =>
        prev.height === next.height &&
        prev.offsetTop === next.offsetTop &&
        prev.keyboardOpen === next.keyboardOpen
          ? prev
          : next,
      );
    };

    const onViewportEvent = () => update(true);

    // iOS Safari / standalone PWAs animate the keyboard over ~250–350ms and
    // sometimes settle visualViewport height/offsetTop after focusin/focusout
    // without firing a final resize event. Re-sample after the animation settles.
    const scheduleSettle = () => {
      update(true);
      timers.push(window.setTimeout(() => update(true), 100));
      timers.push(window.setTimeout(() => update(true), 350));
    };

    update(true);
    const vv = window.visualViewport;
    vv?.addEventListener('resize', onViewportEvent);
    vv?.addEventListener('scroll', onViewportEvent);
    window.addEventListener('resize', onViewportEvent);
    document.addEventListener('focusin', scheduleSettle);
    document.addEventListener('focusout', scheduleSettle);
    return () => {
      for (const id of timers) window.clearTimeout(id);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      vv?.removeEventListener('resize', onViewportEvent);
      vv?.removeEventListener('scroll', onViewportEvent);
      window.removeEventListener('resize', onViewportEvent);
      document.removeEventListener('focusin', scheduleSettle);
      document.removeEventListener('focusout', scheduleSettle);
    };
  }, [enabled, lockViewportPan]);

  return state;
}
