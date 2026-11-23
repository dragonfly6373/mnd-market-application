// Accessible confirmation dialog (ADR-001 D6, Storefront SAD §6). The cancel button is the safe action: it
// has the initial focus, and Escape or a click on the backdrop mean the same as cancel.
//
// Native <dialog> + showModal(): the browser puts it in the top layer and makes the rest of the page inert.
// Tab and Shift+Tab are also cycled here, so focus never leaves the dialog for the browser's own UI. Where
// showModal() is missing (jsdom, very old webviews) the `open` attribute is used and focus is still managed.
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Mounted only while `open` is true. Each open settles once: `onConfirm()` or `onCancel()`, and the parent
 * then closes it. On close, focus returns to the element that had it before the dialog opened.
 *
 * @param {object} props
 * @param {boolean} props.open
 * @param {string} props.title names the dialog
 * @param {import('react').ReactNode} [props.description] describes it
 * @param {string} [props.confirmLabel]
 * @param {string} [props.cancelLabel] the safe action
 * @param {boolean} [props.destructive] styles the confirm button as a danger action
 * @param {() => void} props.onConfirm
 * @param {() => void} props.onCancel
 */
export function ConfirmDialog({ open, ...props }) {
  return open ? <ConfirmDialogPanel {...props} /> : null;
}

function ConfirmDialogPanel({
  title,
  description,
  confirmLabel = 'Đồng ý',
  cancelLabel = 'Hủy',
  destructive = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  // Captured during the first render, before any effect moves focus into the dialog.
  const opener = useRef(document.activeElement);

  // One answer per open, even when Escape fires both keydown and the native cancel event.
  const settled = useRef(false);
  const handlers = useRef({ onConfirm, onCancel });
  useEffect(() => {
    handlers.current = { onConfirm, onCancel };
  });
  const settle = useCallback((answer) => {
    if (settled.current) return;
    settled.current = true;
    handlers.current[answer]?.();
  }, []);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    cancelRef.current.focus();
    const returnTo = opener.current;
    return () => {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      if (returnTo?.isConnected && typeof returnTo.focus === 'function') returnTo.focus();
    };
  }, []);

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      settle('onCancel');
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...dialogRef.current.querySelectorAll(FOCUSABLE)];
    const first = items[0];
    const last = items.at(-1);
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialogRef.current.contains(active) || active === dialogRef.current)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !dialogRef.current.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="confirm-dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onKeyDown={handleKeyDown}
      onCancel={(event) => {
        // Native Escape: never let the browser close the dialog behind React's back.
        event.preventDefault();
        settle('onCancel');
      }}
      onClick={(event) => {
        // The panel fills the <dialog>, so a click whose target is the <dialog> itself is on the backdrop.
        if (event.target === dialogRef.current) settle('onCancel');
      }}
    >
      <div className="confirm-dialog__panel">
        <h2 id={titleId} className="confirm-dialog__title">
          {title}
        </h2>
        {description && (
          <div id={descriptionId} className="confirm-dialog__description">
            {description}
          </div>
        )}
        <div className="confirm-dialog__actions">
          <button ref={cancelRef} type="button" className="button button--secondary" onClick={() => settle('onCancel')}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`button ${destructive ? 'button--danger' : 'button--primary'}`}
            onClick={() => settle('onConfirm')}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/**
 * Promise form for flows such as the stall switch (SAD §6):
 *   const [confirm, confirmDialog] = useConfirm();
 *   if (await confirm({ title, confirmLabel, cancelLabel })) { ... }
 *   return <>...{confirmDialog}</>;
 * Resolves `true` for confirm and `false` for cancel, Escape, a backdrop click, a newer confirm() call, or
 * the owner unmounting.
 */
export function useConfirm() {
  const [request, setRequest] = useState(null);
  const current = useRef(null);
  const nextId = useRef(0);

  const confirm = useCallback(
    (options) =>
      new Promise((resolve) => {
        current.current?.resolve(false);
        nextId.current += 1;
        current.current = { id: nextId.current, options, resolve };
        setRequest(current.current);
      }),
    [],
  );

  const answer = useCallback((value) => {
    current.current?.resolve(value);
    current.current = null;
    setRequest(null);
  }, []);

  useEffect(() => () => current.current?.resolve(false), []);

  const dialog = request ? (
    <ConfirmDialog
      key={request.id}
      open
      {...request.options}
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    />
  ) : null;

  return [confirm, dialog];
}
