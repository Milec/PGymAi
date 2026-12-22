import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';

function mockVisualViewport(initial: { height: number; offsetTop: number }) {
  const listeners = new Map<string, Set<() => void>>();
  const vv = {
    height: initial.height,
    offsetTop: initial.offsetTop,
    addEventListener: (ev: string, fn: () => void) => {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev)!.add(fn);
    },
    removeEventListener: (ev: string, fn: () => void) => {
      listeners.get(ev)?.delete(fn);
    },
    emit: (ev: string) => {
      for (const fn of listeners.get(ev) ?? []) fn();
    },
  };
  Object.defineProperty(window, 'visualViewport', {
    configurable: true,
    value: vv,
  });
  return vv;
}

describe('Modal visualViewport keyboard handling', () => {
  const origInnerHeight = window.innerHeight;
  const origScrollTo = window.scrollTo;

  afterEach(() => {
    vi.useRealTimers();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: origInnerHeight });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
    window.scrollTo = origScrollTo;
  });

  it('constrains the modal backdrop to the visual viewport height with safe-area padding', () => {
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 852 });
    const vv = mockVisualViewport({ height: 852, offsetTop: 0 });

    render(
      <Modal open onClose={() => {}} title="Add Exercise" align="top" fillHeight>
        <div>Results list</div>
      </Modal>,
    );

    const backdrop = document.querySelector('[data-modal-backdrop]') as HTMLElement;
    expect(backdrop).toBeTruthy();
    expect(backdrop.style.height).toBe('852px');
    expect(backdrop.className).toContain('safe-area-inset-top');
    expect(backdrop.className).toContain('items-start');
    expect(screen.getByText('Results list')).toBeVisible();

    // Simulate mobile keyboard opening (352px keyboard leaves 500px visual viewport).
    act(() => {
      vv.height = 500;
      vv.offsetTop = 12;
      vv.emit('resize');
    });

    expect(backdrop.style.height).toBe('500px');
    expect(backdrop.style.top).toBe('12px');
  });

  it('re-syncs cleanly when closing and reopening the keyboard with delayed iOS settle', () => {
    vi.useFakeTimers();
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 852 });
    const vv = mockVisualViewport({ height: 470, offsetTop: 0 });

    render(
      <Modal open onClose={() => {}} title="LOG FOOD" align="top" fillHeight>
        <input aria-label="Search foods" />
      </Modal>,
    );

    const backdrop = document.querySelector('[data-modal-backdrop]') as HTMLElement;
    const input = screen.getByLabelText('Search foods');
    expect(backdrop.style.height).toBe('470px');

    // Close keyboard.
    act(() => {
      vv.height = 852;
      vv.offsetTop = 0;
      fireEvent.focusOut(input);
      vv.emit('resize');
    });
    expect(backdrop.style.height).toBe('852px');

    // Reopen keyboard — iOS fires focusin before the viewport finishes shrinking
    // and settles ~100ms later without necessarily firing a final resize event.
    act(() => {
      fireEvent.focusIn(input);
    });
    vv.height = 460;
    vv.offsetTop = 500; // stale/overshot offset > innerHeight - height (392)
    act(() => {
      vi.advanceTimersByTime(120);
    });

    expect(backdrop.style.height).toBe('460px');
    // Clamped so top + height never exceeds innerHeight (852).
    expect(backdrop.style.top).toBe('392px');

    // Once iOS settles offsetTop back to 0, the second settle tick picks it up.
    vv.offsetTop = 0;
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(backdrop.style.top).toBe('0px');
  });

  it('switches a centered modal to top alignment while the keyboard is open', () => {
    window.scrollTo = vi.fn();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 852 });
    const vv = mockVisualViewport({ height: 852, offsetTop: 0 });

    render(
      <Modal open onClose={() => {}} title="Edit">
        <div>Form</div>
      </Modal>,
    );

    const backdrop = document.querySelector('[data-modal-backdrop]') as HTMLElement;
    expect(backdrop.className).toContain('items-center');

    act(() => {
      vv.height = 480;
      vv.emit('resize');
    });

    expect(backdrop.className).toContain('items-start');
    expect(backdrop.style.height).toBe('480px');
  });

  it('locks body scroll while open and restores scroll position on close', () => {
    const scrollTo = vi.fn();
    window.scrollTo = scrollTo;
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 240 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 852 });
    mockVisualViewport({ height: 852, offsetTop: 0 });

    const { unmount } = render(
      <Modal open onClose={() => {}} title="LOG FOOD">
        <div>Body</div>
      </Modal>,
    );

    expect(document.body.style.position).toBe('fixed');
    expect(document.body.style.top).toBe('-240px');
    expect(document.documentElement.style.overflow).toBe('hidden');

    unmount();

    expect(document.body.style.position).toBe('');
    expect(document.documentElement.style.overflow).toBe('');
    expect(scrollTo).toHaveBeenCalledWith(0, 240);
  });
});
