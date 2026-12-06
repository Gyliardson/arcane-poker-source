import { useLayoutEffect, useRef, type ComponentPropsWithoutRef, type RefObject } from 'react';

const tabStops = 'a[href], button, input, select, textarea, summary, iframe, [tabindex]';

function keepTabInDialog(dialog: HTMLDialogElement, event: KeyboardEvent) {
  if (event.key !== 'Tab' || event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey
    || (event.target instanceof Element && event.target.closest('dialog') !== dialog)) return;
  const stops = [...dialog.querySelectorAll<HTMLElement>(tabStops)].filter((element) =>
    element.tabIndex >= 0 && !element.matches(':disabled') && !element.closest('[inert]')
    && element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible');
  const first = stops[0];
  const last = stops.at(-1);
  const active = document.activeElement;
  const beforeFirst = active instanceof HTMLElement
    && active.tabIndex < 0
    && Boolean(first && active.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING);
  const wrap = event.shiftKey ? active === first || beforeFirst : active === last;
  if (!first || wrap || active === dialog) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}

/** Adopt native modality while preserving each screen's existing panel and backdrop. */
export function useModalDialog(
  ref: RefObject<HTMLDialogElement | null>,
  { fallbackFocus, restoreFocus }: {
    fallbackFocus?: RefObject<HTMLElement | null>;
    restoreFocus?: RefObject<HTMLElement | null>;
  } = {},
) {
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = restoreFocus?.current ?? document.activeElement;
    const initialFocus = dialog.querySelector<HTMLElement>('[data-dialog-focus]');
    initialFocus?.setAttribute('autofocus', '');
    dialog.showModal();
    initialFocus?.removeAttribute('autofocus');
    initialFocus?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => keepTabInDialog(dialog, event);
    dialog.addEventListener('keydown', onKeyDown);

    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
      dialog.close();
      if (previous instanceof HTMLElement && previous !== document.body && previous.isConnected) {
        previous.focus({ preventScroll: true });
        if (document.activeElement === previous) return;
      }
      fallbackFocus?.current?.focus({ preventScroll: true });
    };
  }, [ref, fallbackFocus, restoreFocus]);
}

type Props = Omit<ComponentPropsWithoutRef<'dialog'>, 'open' | 'onCancel' | 'onClick'> & {
  onDismiss?: () => void;
  dismissOnBackdrop?: boolean;
  fallbackFocus?: RefObject<HTMLElement | null>;
};

export function ModalOverlay({
  className = '', onDismiss, dismissOnBackdrop, fallbackFocus, ...props
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  useModalDialog(dialog, { fallbackFocus });
  return (
    <dialog
      {...props}
      ref={dialog}
      className={`modal-backdrop ${className}`}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onDismiss?.();
      }}
      onClick={(event) => {
        if (dismissOnBackdrop && event.target === event.currentTarget) onDismiss?.();
      }}
    />
  );
}
