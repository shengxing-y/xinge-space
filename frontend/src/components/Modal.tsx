import {
  forwardRef, useEffect, useImperativeHandle, useRef,
  type ReactNode, type RefObject,
} from 'react';

export interface ModalProps {
  open: boolean;
  onRequestClose: () => void;
  labelledBy: string;
  children: ReactNode;
  className?: string;
  initialFocusRef?: RefObject<HTMLElement | null>;
  restoreFocus?: () => HTMLElement | null;
  resetKey?: string;
}

// A newly opened dialog invalidates an older dialog's deferred focus restoration.
let focusEpoch = 0;
let bodyLockCount = 0;
let unlockBody: (() => void) | undefined;

function lockBody() {
  if (bodyLockCount++ === 0) {
    const body = document.body;
    const properties = ['position', 'top', 'left', 'width', 'overflow', 'padding-right'] as const;
    const saved = properties.map(property => ({
      property,
      value: body.style.getPropertyValue(property),
      priority: body.style.getPropertyPriority(property),
    }));
    const { scrollX, scrollY } = window;
    const scrollbar = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    const padding = Number.parseFloat(window.getComputedStyle(body).paddingRight) || 0;
    body.style.setProperty('position', 'fixed');
    body.style.setProperty('top', `${-scrollY}px`);
    body.style.setProperty('left', `${-scrollX}px`);
    body.style.setProperty('width', '100%');
    body.style.setProperty('overflow', 'hidden');
    if (scrollbar > 0) body.style.setProperty('padding-right', `${padding + scrollbar}px`);
    unlockBody = () => {
      for (const { property, value, priority } of saved) {
        if (value) body.style.setProperty(property, value, priority);
        else body.style.removeProperty(property);
      }
      window.scrollTo(scrollX, scrollY);
    };
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (--bodyLockCount === 0) {
      unlockBody?.();
      unlockBody = undefined;
    }
  };
}

function isVisible(element: HTMLElement | null): element is HTMLElement {
  if (!element?.isConnected || element.closest('[hidden], [inert], dialog:not([open])')) return false;
  if (element.matches(':disabled')) return false;
  const style = window.getComputedStyle(element);
  return style.visibility !== 'hidden' && style.display !== 'none' && element.getClientRects().length > 0;
}

function focusEntry(dialog: HTMLDialogElement, initial: HTMLElement | null | undefined) {
  const target = initial && dialog.contains(initial) && isVisible(initial)
    ? initial
    : Array.from(dialog.querySelectorAll<HTMLElement>(
      '[autofocus], button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    )).find(isVisible) ?? dialog;
  target.focus({ preventScroll: true });
}

/** Native top-layer dialog, kept under the theme root so CSS tokens inherit. */
export const Modal = forwardRef<HTMLDialogElement, ModalProps>(function Modal({
  open, onRequestClose, labelledBy, children, className, initialFocusRef, restoreFocus, resetKey,
}, forwardedRef) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const latest = useRef({ open, onRequestClose, initialFocusRef, restoreFocus });
  latest.current = { open, onRequestClose, initialFocusRef, restoreFocus };
  const previousFocus = useRef<HTMLElement | null>(null);
  const restoreTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousResetKey = useRef(resetKey);

  useImperativeHandle(forwardedRef, () => dialogRef.current!, []);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (restoreTimer.current !== null) {
      clearTimeout(restoreTimer.current);
      restoreTimer.current = null;
    }
    ++focusEpoch;
    const active = document.activeElement;
    // Keep the original trigger through StrictMode's setup/cleanup/setup replay.
    if (active instanceof HTMLElement && !dialog.contains(active)) previousFocus.current = active;
    let activeSession = true;
    let pointer: { id: number; x: number; y: number } | null = null;
    let backdropGesture = false;
    const outside = (event: MouseEvent) => {
      const bounds = dialog.getBoundingClientRect();
      return event.clientX < bounds.left || event.clientX > bounds.right
        || event.clientY < bounds.top || event.clientY > bounds.bottom;
    };
    const onCancel = (event: Event) => {
      event.preventDefault();
      latest.current.onRequestClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const targets = Array.from(dialog.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(isVisible);
      const first = targets[0], last = targets[targets.length - 1];
      if (!first) { event.preventDefault(); dialog.focus({ preventScroll: true }); return; }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
        event.preventDefault(); last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog)) {
        event.preventDefault(); first.focus({ preventScroll: true });
      }
    };
    const onClose = () => {
      // Ignore our close(), including a queued close event from a prior session.
      if (activeSession && latest.current.open && !dialog.open) latest.current.onRequestClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      backdropGesture = false;
      pointer = event.button === 0 && event.isPrimary !== false && event.target === dialog && outside(event)
        ? { id: event.pointerId, x: event.clientX, y: event.clientY }
        : null;
    };
    const onPointerMove = (event: PointerEvent) => {
      if (pointer && pointer.id === event.pointerId
        && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > 5) pointer = null;
    };
    const onPointerUp = (event: PointerEvent) => {
      backdropGesture = Boolean(pointer && pointer.id === event.pointerId && event.target === dialog
        && outside(event) && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) <= 5);
      pointer = null;
    };
    const onPointerCancel = () => { pointer = null; backdropGesture = false; };
    const onClick = (event: MouseEvent) => {
      const shouldClose = backdropGesture && event.target === dialog && outside(event);
      backdropGesture = false;
      if (shouldClose) latest.current.onRequestClose();
    };
    dialog.addEventListener('keydown', onKeyDown);
    dialog.addEventListener('cancel', onCancel);
    dialog.addEventListener('close', onClose);
    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointermove', onPointerMove);
    dialog.addEventListener('pointerup', onPointerUp);
    dialog.addEventListener('pointercancel', onPointerCancel);
    dialog.addEventListener('click', onClick);
    if (!dialog.open) dialog.showModal();
    const releaseBody = lockBody();
    dialog.scrollTop = 0;
    focusEntry(dialog, latest.current.initialFocusRef?.current);

    return () => {
      activeSession = false;
      dialog.removeEventListener('keydown', onKeyDown);
      dialog.removeEventListener('cancel', onCancel);
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointermove', onPointerMove);
      dialog.removeEventListener('pointerup', onPointerUp);
      dialog.removeEventListener('pointercancel', onPointerCancel);
      dialog.removeEventListener('click', onClick);
      if (dialog.open) dialog.close();
      releaseBody();
      const epoch = ++focusEpoch;
      const candidate = previousFocus.current;
      const fallback = latest.current.restoreFocus;
      restoreTimer.current = setTimeout(() => {
        restoreTimer.current = null;
        if (epoch !== focusEpoch || document.querySelector('dialog[open]')) return;
        const target = isVisible(candidate) ? candidate : fallback?.() ?? null;
        if (isVisible(target)) target.focus({ preventScroll: true });
      }, 0);
    };
  }, [open]);

  useEffect(() => {
    if (previousResetKey.current === resetKey) return;
    previousResetKey.current = resetKey;
    const dialog = dialogRef.current;
    if (open && dialog?.open) {
      dialog.scrollTop = 0;
      focusEntry(dialog, latest.current.initialFocusRef?.current);
    }
  }, [open, resetKey]);

  return (
    <dialog
      ref={dialogRef}
      className={['rj-modal', className].filter(Boolean).join(' ')}
      aria-labelledby={labelledBy}
      aria-modal="true"
      data-state={open ? 'open' : 'closed'}
      tabIndex={-1}
    >
      {children}
    </dialog>
  );
});

export default Modal;
