import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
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

  afterEach(() => {
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: origInnerHeight });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: undefined });
  });

  it('constrains the modal backdrop to the visual viewport height above the keyboard', () => {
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

  it('switches a centered modal to top alignment while the keyboard is open', () => {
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
});
