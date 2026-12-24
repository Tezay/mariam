import { useRef } from 'react';

/** What had the focus, or the button of the menu that held it: a closed menu is gone. */
function currentOpener(): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null;
  const menu = active?.closest('[role="menu"]');
  return menu ? document.getElementById(menu.getAttribute('aria-labelledby') ?? '') : active;
}

/**
 * Gives the focus back to what opened a dialog. Radix does so for its own `Trigger`
 * only, and most dialogs here open from a state, without one.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = currentOpener();
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      opener.current?.focus();
    },
  };
}

/** For a closed menu: what it opened, a popover or a dialog, may hold the focus already. */
export function leaveMovedFocus(event: Event) {
  if (document.activeElement !== document.body) event.preventDefault();
}
