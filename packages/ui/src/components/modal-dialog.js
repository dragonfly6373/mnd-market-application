// Shared handling for the native modal <dialog>s in this package (ConfirmDialog, PhotoViewer).
// showModal() puts the dialog in the top layer and makes the rest of the page inert. Tab and Shift+Tab are
// also cycled here, so focus never leaves the dialog for the browser's own UI. Where showModal() is missing
// (jsdom, very old webviews) the `open` attribute is used and focus is still managed.
import { useLayoutEffect, useRef } from 'react';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Opens `dialogRef` as a modal when the component mounts and focuses `initialFocusRef`. On unmount it
 * closes the dialog and moves focus back: to `returnFocusRef.current()` when that gives a connected element,
 * otherwise to the element that had focus before the dialog opened.
 */
export function useModalDialog(dialogRef, initialFocusRef, returnFocusRef = null) {
  // Captured during the first render, before any effect moves focus into the dialog.
  const opener = useRef(document.activeElement);
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    initialFocusRef.current?.focus();
    const fallback = opener.current;
    // A function, called at close so that it can name the element for the state at that time.
    const returnFocus = returnFocusRef?.current;
    return () => {
      if (typeof dialog.close === 'function' && dialog.open) dialog.close();
      const preferred = returnFocus?.();
      const target = preferred?.isConnected ? preferred : fallback;
      if (target?.isConnected && typeof target.focus === 'function') target.focus();
    };
    // Runs once per open: the refs are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Keeps Tab and Shift+Tab inside `dialog`. Call from the dialog's keydown handler. */
export function trapTab(event, dialog) {
  if (event.key !== 'Tab') return;
  const items = [...dialog.querySelectorAll(FOCUSABLE)];
  const first = items[0];
  const last = items.at(-1);
  const active = document.activeElement;
  if (!first) {
    event.preventDefault();
    return;
  }
  if (event.shiftKey && (active === first || !dialog.contains(active) || active === dialog)) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (active === last || !dialog.contains(active))) {
    event.preventDefault();
    first.focus();
  }
}
