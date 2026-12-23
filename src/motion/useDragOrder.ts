import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type RefObject } from 'react';
import { drawnAt } from '../components/Transit/useFit';

// ── Drag to reorder ──────────────────────────────────────────────────────────
// A row of equal cards (it may wrap to more rows), moved by dragging. A mouse picks a card up as soon as
// it moves; a finger has to rest on it for a moment first, so swiping the row
// still scrolls it. Near an edge the row scrolls along. Alt + arrow moves the
// focused card for the keyboard. A tap or click stays a tap.

const HOLD_MS = 260;    // finger rests this long to pick up
const SLACK = 6;        // px of movement before it counts
const EDGE = 44;        // px from the edge where the row starts to scroll

interface Place { x: number; y: number }
interface Drag { from: number; to: number; dx: number; dy: number; places: Place[] }

export function useDragOrder(row: RefObject<HTMLElement | null>, count: number, onMove: (from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const finish = useRef<(() => void) | null>(null);
  const swallowClick = useRef(false);
  useEffect(() => () => finish.current?.(), []);

  const start = (e: PointerEvent<HTMLElement>, from: number) => {
    const el = row.current;
    if (!el || count < 2 || e.button !== 0 || !e.isPrimary || finish.current) return;
    swallowClick.current = false;
    const touch = e.pointerType !== 'mouse';
    const id = e.pointerId, x0 = e.clientX, y0 = e.clientY, scroll0 = el.scrollLeft, drawn = drawnAt(el);
    const places = [...el.children].slice(0, count).map(c => ({ x: (c as HTMLElement).offsetLeft, y: (c as HTMLElement).offsetTop }));
    const xs = places.map(p => p.x), ys = places.map(p => p.y), home = places[from];
    const within = (v: number, of: number[], at: number) => Math.max(Math.min(...of) - at, Math.min(Math.max(...of) - at, v));
    let x = x0, y = y0, live = false, frame = 0;
    let now: Drag = { from, to: from, dx: 0, dy: 0, places };

    const update = () => {
      const dx = within((x - x0) / drawn + el.scrollLeft - scroll0, xs, home.x), dy = within((y - y0) / drawn, ys, home.y);
      const far = (p: Place) => Math.hypot(p.x - home.x - dx, p.y - home.y - dy);
      const to = places.reduce((best, p, i) => (far(p) < far(places[best]) ? i : best), from);
      now = { from, to, dx, dy, places };
      setDrag(now);
    };
    const follow = () => {
      const box = el.getBoundingClientRect();
      const push = x < box.left + EDGE ? -7 : x > box.right - EDGE ? 7 : 0;
      if (push) { const was = el.scrollLeft; el.scrollLeft += push; if (el.scrollLeft !== was) update(); }
      frame = requestAnimationFrame(follow);
    };
    const pickUp = () => { live = true; swallowClick.current = true; navigator.vibrate?.(8); update(); frame = requestAnimationFrame(follow); };
    const hold = touch ? window.setTimeout(pickUp, HOLD_MS) : 0;

    const end = () => {
      clearTimeout(hold); cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('touchmove', still);
      finish.current = null;
      window.setTimeout(() => { swallowClick.current = false; }, 60);   // the drop's own click has passed
      setDrag(null);
    };
    const move = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      x = ev.clientX; y = ev.clientY;
      if (live) { update(); return; }
      if (Math.hypot(x - x0, ev.clientY - y0) < SLACK) return;
      if (touch) end(); else pickUp();   // a finger that moves early is scrolling
    };
    const up = (ev: globalThis.PointerEvent) => {
      if (ev.pointerId !== id) return;
      end();
      if (live && now.to !== from) onMove(from, now.to);
    };
    // Once a card is up, the page must not scroll under the finger.
    const still = (ev: TouchEvent) => { if (live) ev.preventDefault(); };

    finish.current = end;
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', end);
    window.addEventListener('touchmove', still, { passive: false });
  };

  const card = (i: number) => {
    let style: CSSProperties = { touchAction: 'manipulation', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' };
    if (drag) {
      const { from, to, dx, dy, places } = drag;
      const goes = i > from && i <= to ? i - 1 : i < from && i >= to ? i + 1 : i;
      const move = i === from ? { x: dx, y: dy } : { x: (places[goes]?.x ?? 0) - (places[i]?.x ?? 0), y: (places[goes]?.y ?? 0) - (places[i]?.y ?? 0) };
      style = {
        ...style, transform: `translate(${move.x}px, ${move.y}px)${i === from ? ' scale(1.03)' : ''}`, cursor: 'grabbing',
        transition: i === from ? 'none' : 'transform 200ms ease', zIndex: i === from ? 2 : 1, position: 'relative',
      };
    }
    return {
      style,
      onPointerDown: (e: PointerEvent<HTMLElement>) => start(e, i),
      onClickCapture: (e: MouseEvent) => { if (swallowClick.current) { swallowClick.current = false; e.stopPropagation(); e.preventDefault(); } },
      onContextMenu: (e: MouseEvent) => { if (finish.current) e.preventDefault(); },
      onKeyDown: (e: KeyboardEvent) => {
        const to = i + (e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0);
        if (e.altKey && to !== i && to >= 0 && to < count) { e.preventDefault(); onMove(i, to); }
      },
    };
  };
  return { card, dragging: drag?.from ?? null };
}
