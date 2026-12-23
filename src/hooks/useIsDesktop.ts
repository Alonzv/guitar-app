import { useSyncExternalStore } from 'react';

// ── How much room there is ───────────────────────────────────────────────────
// On a computer the app is one window that fits itself to any size (see
// Transit/useFit), so the desktop shell stays however small the window gets.
// Phones, and tablets held upright, get the page that scrolls.

const listeners = (fn: () => void) => { window.addEventListener('resize', fn); return () => window.removeEventListener('resize', fn); };
const computer = () => navigator.maxTouchPoints === 0 && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
export const windowShell = () => computer() || window.innerWidth >= 1024;

/** The desktop shell: a window, not a page. */
export const useWindowShell = () => useSyncExternalStore(listeners, windowShell, () => false);

/** Room for a tool's wide, side-by-side layout. */
export const useIsDesktop = () => useSyncExternalStore(listeners, () => windowShell() && window.innerWidth >= 700, () => false);

/** The window's size, as "width×height" pieces. */
export function useWindowSize() {
  const w = useSyncExternalStore(listeners, () => window.innerWidth, () => 1280);
  const h = useSyncExternalStore(listeners, () => window.innerHeight, () => 800);
  return { w, h };
}
