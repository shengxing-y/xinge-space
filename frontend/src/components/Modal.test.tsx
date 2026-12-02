import { StrictMode, createRef } from 'react';
import { act, cleanup, fireEvent, render, renderHook } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal, type ModalProps } from './Modal';
import { useReducedMotion } from '../hooks/useReducedMotion';

let showModal: ReturnType<typeof vi.fn<() => void>>;
let close: ReturnType<typeof vi.fn<() => void>>;
let originalBodyStyle: string | null;
const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close');

function view(props: Partial<ModalProps> = {}) {
  return <Modal open onRequestClose={() => {}} labelledBy="modal-title" {...props}>
    <h2 id="modal-title">Reader</h2><button>Close reader</button>
  </Modal>;
}

function pointer(target: Element, type: string, x: number, y: number, id = 1) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(event, { pointerId: { value: id }, isPrimary: { value: true } });
  fireEvent(target, event);
}

beforeEach(() => {
  vi.useFakeTimers();
  originalBodyStyle = document.body.getAttribute('style');
  showModal = vi.fn(function (this: HTMLDialogElement) { this.open = true; });
  close = vi.fn(function (this: HTMLDialogElement) {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  });
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue({
    length: 1, item: () => null, [Symbol.iterator]: () => [][Symbol.iterator](),
  });
  vi.spyOn(HTMLDialogElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 100, y: 100, left: 100, top: 100, right: 300, bottom: 300,
    width: 200, height: 200, toJSON: () => ({}),
  });
});

afterEach(() => {
  cleanup();
  act(() => { vi.runOnlyPendingTimers(); });
  if (originalBodyStyle === null) document.body.removeAttribute('style');
  else document.body.setAttribute('style', originalBodyStyle);
  vi.restoreAllMocks();
  if (originalShowModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, 'close', originalClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Modal', () => {
  it('renders in the theme tree, forwards its native ref and follows controlled open', () => {
    const ref = createRef<HTMLDialogElement>();
    const onRequestClose = vi.fn();
    const { container, rerender } = render(<div className="react-journal">
      <Modal ref={ref} open={false} labelledBy="title" className="reader" onRequestClose={onRequestClose}>
        <h2 id="title">Reader</h2>
      </Modal>
    </div>);
    const dialog = ref.current!;
    expect(container.querySelector('.react-journal > dialog')).toBe(dialog);
    expect(dialog).toHaveClass('rj-modal', 'reader');
    expect(dialog).toHaveAttribute('aria-labelledby', 'title');
    expect(dialog).toHaveAttribute('data-state', 'closed');
    expect(showModal).not.toHaveBeenCalled();
    rerender(view({ onRequestClose }));
    expect(showModal).toHaveBeenCalledOnce();
    expect(container.querySelector('dialog')).toHaveAttribute('data-state', 'open');
    rerender(view({ open: false, onRequestClose }));
    expect(close).toHaveBeenCalledOnce();
    expect(onRequestClose).not.toHaveBeenCalled();
  });

  it('prevents native cancel and requests a route close without closing itself', () => {
    const onRequestClose = vi.fn();
    const { container } = render(view({ onRequestClose }));
    const dialog = container.querySelector('dialog')!;
    const cancel = new Event('cancel', { cancelable: true });
    fireEvent(dialog, cancel);
    expect(cancel.defaultPrevented).toBe(true);
    expect(onRequestClose).toHaveBeenCalledOnce();
    expect(dialog.open).toBe(true);
    expect(close).not.toHaveBeenCalled();
  });

  it('reports an unexpected native close but never its own cleanup close', () => {
    const onRequestClose = vi.fn();
    const { container, unmount } = render(view({ onRequestClose }));
    act(() => { container.querySelector('dialog')!.close(); });
    expect(onRequestClose).toHaveBeenCalledOnce();
    unmount();
    expect(onRequestClose).toHaveBeenCalledOnce();
  });

  it('requires an entire stationary backdrop gesture and rejects content, bare clicks and drags', () => {
    const onRequestClose = vi.fn();
    const { container, getByRole } = render(view({ onRequestClose }));
    const dialog = container.querySelector('dialog')!;
    const click = (x: number, y: number) => fireEvent.click(dialog, { clientX: x, clientY: y });
    click(10, 10);
    pointer(dialog, 'pointerdown', 150, 150);
    pointer(dialog, 'pointerup', 10, 10);
    click(10, 10);
    pointer(dialog, 'pointerdown', 10, 10);
    pointer(dialog, 'pointerup', 150, 150);
    click(150, 150);
    pointer(dialog, 'pointerdown', 10, 10);
    pointer(dialog, 'pointermove', 80, 10);
    pointer(dialog, 'pointerup', 10, 10);
    click(10, 10);
    pointer(dialog, 'pointerdown', 10, 10);
    pointer(dialog, 'pointercancel', 10, 10);
    pointer(dialog, 'pointerup', 10, 10);
    click(10, 10);
    pointer(getByRole('button'), 'pointerdown', 10, 10);
    pointer(dialog, 'pointerup', 10, 10);
    click(10, 10);
    expect(onRequestClose).not.toHaveBeenCalled();
    pointer(dialog, 'pointerdown', 10, 10);
    pointer(dialog, 'pointerup', 11, 10);
    click(11, 10);
    expect(onRequestClose).toHaveBeenCalledOnce();
    expect(dialog.open).toBe(true);
  });

  it('restores exact body properties, scroll offsets and releases only once', () => {
    document.body.style.cssText = 'position: relative !important; top: 3px; left: 4px; width: 90%; overflow: auto; padding-right: 7px !important; color: red;';
    const saved = document.body.style.cssText;
    vi.spyOn(window, 'scrollX', 'get').mockReturnValue(12);
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(240);
    vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1000);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(980);
    const { rerender, unmount } = render(view());
    expect(document.body.style.position).toBe('fixed');
    expect(document.body.style.top).toBe('-240px');
    expect(document.body.style.left).toBe('-12px');
    expect(document.body.style.paddingRight).toBe('27px');
    rerender(view({ open: false }));
    expect(document.body.style.cssText).toBe(saved);
    expect(window.scrollTo).toHaveBeenCalledExactlyOnceWith(12, 240);
    unmount();
    expect(window.scrollTo).toHaveBeenCalledOnce();
  });

  it('keeps the body locked until the final open Modal releases it', () => {
    const first = render(view());
    const second = render(view());
    first.unmount();
    expect(document.body.style.position).toBe('fixed');
    expect(window.scrollTo).not.toHaveBeenCalled();
    second.unmount();
    expect(document.body.style.position).not.toBe('fixed');
    expect(window.scrollTo).toHaveBeenCalledOnce();
  });

  it('resetKey resets scroll and initial focus without reopening or relocking', () => {
    const initial = createRef<HTMLButtonElement>();
    const children = <><h2 id="modal-title">Reader</h2><button ref={initial}>Initial</button><input aria-label="Copy" /></>;
    const { container, rerender, getByRole } = render(<Modal open labelledBy="modal-title" onRequestClose={() => {}} initialFocusRef={initial} resetKey="one">{children}</Modal>);
    const dialog = container.querySelector('dialog')!;
    expect(document.activeElement).toBe(initial.current);
    dialog.scrollTop = 320;
    getByRole('textbox').focus();
    rerender(<Modal open labelledBy="modal-title" onRequestClose={() => {}} initialFocusRef={initial} resetKey="two">{children}</Modal>);
    expect(dialog.scrollTop).toBe(0);
    expect(document.activeElement).toBe(initial.current);
    expect(showModal).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('survives StrictMode replay and restores the trigger asynchronously with preventScroll', () => {
    const onRequestClose = vi.fn();
    const { getByText, rerender } = render(<StrictMode><button>Trigger</button>{view({ open: false, onRequestClose })}</StrictMode>);
    const trigger = getByText('Trigger');
    trigger.focus();
    const focus = vi.spyOn(trigger, 'focus');
    rerender(<StrictMode><button>Trigger</button>{view({ onRequestClose })}</StrictMode>);
    act(() => { vi.runOnlyPendingTimers(); });
    expect(document.activeElement).not.toBe(trigger);
    expect(onRequestClose).not.toHaveBeenCalled();
    rerender(<StrictMode><button>Trigger</button>{view({ open: false, onRequestClose })}</StrictMode>);
    expect(focus).not.toHaveBeenCalled();
    act(() => { vi.runOnlyPendingTimers(); });
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true });
    expect(onRequestClose).not.toHaveBeenCalled();
  });

  it('handles initially open StrictMode replay without stale focus or duplicate listeners', () => {
    const onRequestClose = vi.fn();
    const { container, unmount } = render(<StrictMode>{view({ onRequestClose })}</StrictMode>);
    expect(showModal).toHaveBeenCalledTimes(2);
    act(() => { vi.runOnlyPendingTimers(); });
    expect(document.activeElement?.closest('dialog')).toBe(container.querySelector('dialog'));
    fireEvent(container.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    expect(onRequestClose).toHaveBeenCalledOnce();
    unmount();
    act(() => { vi.runOnlyPendingTimers(); });
    expect(vi.getTimerCount()).toBe(0);
    expect(onRequestClose).toHaveBeenCalledOnce();
  });

  it('uses restoreFocus when the trigger is hidden or gone', () => {
    const fallback = createRef<HTMLButtonElement>();
    const restoreFocus = vi.fn(() => fallback.current);
    const { getByText, rerender } = render(<><button>Trigger</button><button ref={fallback}>Fallback</button>{view({ open: false, restoreFocus })}</>);
    getByText('Trigger').focus();
    rerender(<><button>Trigger</button><button ref={fallback}>Fallback</button>{view({ restoreFocus })}</>);
    getByText('Trigger').hidden = true;
    rerender(<><button hidden>Trigger</button><button ref={fallback}>Fallback</button>{view({ open: false, restoreFocus })}</>);
    act(() => { vi.runOnlyPendingTimers(); });
    expect(restoreFocus).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(fallback.current);
  });

  it('does not steal focus from another dialog or a new open session', () => {
    const first = render(view());
    first.unmount();
    const second = render(view());
    const active = document.activeElement;
    act(() => { vi.runOnlyPendingTimers(); });
    expect(document.activeElement).toBe(active);
    const other = document.createElement('dialog');
    other.open = true;
    document.body.append(other);
    second.unmount();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    act(() => { vi.runOnlyPendingTimers(); });
    expect(focus).not.toHaveBeenCalled();
    other.remove();
  });
});

describe('useReducedMotion', () => {
  it('subscribes to matchMedia, updates and removes the same listener', () => {
    const listeners = new Set<EventListenerOrEventListenerObject>();
    const media = {
      matches: false,
      addEventListener: vi.fn((_type: string, listener: EventListenerOrEventListenerObject) => { listeners.add(listener); }),
      removeEventListener: vi.fn((_type: string, listener: EventListenerOrEventListenerObject) => { listeners.delete(listener); }),
    };
    vi.stubGlobal('matchMedia', vi.fn(() => media));
    const { result, unmount } = renderHook(useReducedMotion);
    expect(result.current).toBe(false);
    act(() => {
      media.matches = true;
      for (const listener of listeners) {
        if (typeof listener === 'function') listener(new Event('change'));
        else listener.handleEvent(new Event('change'));
      }
    });
    expect(result.current).toBe(true);
    unmount();
    expect(media.removeEventListener).toHaveBeenCalledWith('change', media.addEventListener.mock.calls[0][1]);
    expect(listeners.size).toBe(0);
  });

  it('defaults to reduced motion for SSR and browsers without matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(useReducedMotion).result.current).toBe(true);
    function Probe() { return <span>{String(useReducedMotion())}</span>; }
    expect(renderToString(<Probe />)).toBe('<span>true</span>');
  });
});
