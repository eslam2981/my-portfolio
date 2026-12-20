import { useEffect, useRef } from 'react';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Shared modal-dialog focus management.
 *
 * While `open` is true:
 * - focus moves into the dialog (first focusable element, else the container)
 * - Tab / Shift+Tab are trapped inside, wrapping at both ends
 * - everything outside the dialog is made inert (and aria-hidden)
 * - body and documentElement scroll are locked
 * On close (or unmount) inert/scroll are restored and focus returns to the
 * element that opened the dialog. Escape handling stays with the caller.
 *
 * Attach the returned ref to the dialog container (give it tabIndex={-1}).
 */
export function useDialogFocus(open) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    const trigger = /** @type {HTMLElement | null} */ (document.activeElement);

    // Make everything outside the dialog inert: walk up to <body>,
    // inerting every sibling subtree that does not contain the dialog.
    const inerted = [];
    let node = dialog;
    while (node && node !== document.body) {
      const parent = node.parentElement;
      if (!parent) break;
      for (const sibling of parent.children) {
        if (sibling === node || sibling.contains(dialog)) continue;
        inerted.push({
          el: sibling,
          inert: sibling.inert === true,
          ariaHidden: sibling.getAttribute('aria-hidden'),
        });
        sibling.inert = true;
        sibling.setAttribute('aria-hidden', 'true');
      }
      node = parent;
    }

    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    const focusables = () =>
      Array.from(dialog.querySelectorAll(FOCUSABLE)).filter(
        (el) => !el.hasAttribute('disabled') && el.offsetParent !== null,
      );

    const first = focusables()[0];
    (first ?? dialog).focus({ preventScroll: true });

    const onKeyDown = (e) => {
      if (e.key !== 'Tab') return;
      const items = focusables();
      if (items.length === 0) {
        e.preventDefault();
        dialog.focus({ preventScroll: true });
        return;
      }
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey) {
        if (active === firstEl || active === dialog || !dialog.contains(active)) {
          e.preventDefault();
          lastEl.focus({ preventScroll: true });
        }
      } else if (active === lastEl || !dialog.contains(active)) {
        e.preventDefault();
        firstEl.focus({ preventScroll: true });
      }
    };
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      for (const { el, inert, ariaHidden } of inerted) {
        el.inert = inert;
        if (ariaHidden === null) el.removeAttribute('aria-hidden');
        else el.setAttribute('aria-hidden', ariaHidden);
      }
      if (prevBodyOverflow) document.body.style.overflow = prevBodyOverflow;
      else document.body.style.removeProperty('overflow');
      if (prevHtmlOverflow) document.documentElement.style.overflow = prevHtmlOverflow;
      else document.documentElement.style.removeProperty('overflow');
      if (trigger && typeof trigger.focus === 'function' && document.contains(trigger)) {
        trigger.focus({ preventScroll: true });
      }
    };
  }, [open]);

  return dialogRef;
}
