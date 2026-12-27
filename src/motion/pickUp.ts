import type { PointerEvent } from 'react';

// ── Picking a card up ────────────────────────────────────────────────────────
// Shared by every drag in the app. A mouse picks a card up as soon as it moves; a
// finger has to rest on it for a moment first, so a swipe still scrolls. A tap
// or click stays a tap.

const HOLD_MS = 260;    // finger rests this long to pick up
const SLACK = 6;        // px of movement before it counts

interface Steps {
  lift: () => void;
  move: (x: number, y: number) => void;
  /** Always called, once. `dropped`: it was up, and was let go (not cut short). */
  end: (dropped: boolean) => void;
}

/** Follows one press until it ends. Returns a way to cut it short. */
export function pickUp(e: PointerEvent<HTMLElement>, on: Steps): () => void {
  const touch = e.pointerType !== 'mouse', id = e.pointerId, x0 = e.clientX, y0 = e.clientY;
  let live = false, x = x0, y = y0;
  const lift = () => { live = true; navigator.vibrate?.(8); on.lift(); on.move(x, y); };
  const hold = touch ? window.setTimeout(lift, HOLD_MS) : 0;

  const finish = (dropped: boolean) => {
    clearTimeout(hold);
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cut);
    window.removeEventListener('touchmove', still);
    on.end(dropped);
  };
  const cut = () => finish(false);
  const move = (ev: globalThis.PointerEvent) => {
    if (ev.pointerId !== id) return;
    x = ev.clientX; y = ev.clientY;
    if (live) { on.move(x, y); return; }
    if (Math.hypot(x - x0, y - y0) < SLACK) return;
    if (touch) cut(); else lift();   // a finger that moves early is scrolling
  };
  const up = (ev: globalThis.PointerEvent) => { if (ev.pointerId === id) finish(live); };
  // Once a card is up, the page must not scroll under the finger.
  const still = (ev: TouchEvent) => { if (live) ev.preventDefault(); };

  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cut);
  window.addEventListener('touchmove', still, { passive: false });
  return cut;
}
